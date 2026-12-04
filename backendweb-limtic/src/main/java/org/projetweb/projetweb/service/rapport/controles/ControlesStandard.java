package org.projetweb.projetweb.service.rapport.controles;

import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.These;
import org.projetweb.projetweb.model.rapport.BudgetRapport;
import org.projetweb.projetweb.model.rapport.EvenementLigne;
import org.projetweb.projetweb.model.rapport.LigneBudget;
import org.projetweb.projetweb.model.rapport.ResumeRapport;
import org.projetweb.projetweb.service.rapport.LignesRapportService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.projetweb.projetweb.service.rapport.Rubriques;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Contexte;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Element;
import org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Contrôles du rapport (hors BILAN_CHIFFRES, voir {@link ControleBilanChiffres}), un bean par règle de
 * {@code report-checks.config.ts}. Seuils : {@link #LIMITE_RESUME}, {@link #DOCTORAT_ANNEES},
 * {@link #VARIATION_PCT}, {@link #VARIATION_MIN} (CHECK_LIMITS du front).
 */
public final class ControlesStandard {

    private ControlesStandard() {}

    public static final int LIMITE_RESUME = 500;
    public static final int DOCTORAT_ANNEES = 6;
    public static final int VARIATION_PCT = 50;
    public static final int VARIATION_MIN = 3;

    static final List<String> FORMULAIRES = List.of("F1", "F2", "F18");
    static final List<String> TABLES = Rubriques.ORDRE.stream().filter(c -> !FORMULAIRES.contains(c)).toList();

    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.FRENCH);

    // ─── Outils communs ────────────────────────────────────────────────────

    /** Base : code, niveau et rubriques fixés à la construction. */
    abstract static class Base implements ControleRapport {
        private final String code;
        private final Niveau niveau;
        private final List<String> sections;

        Base(String code, Niveau niveau, List<String> sections) {
            this.code = code;
            this.niveau = niveau;
            this.sections = sections;
        }

        @Override public String code() { return code; }
        @Override public Niveau niveau() { return niveau; }
        @Override public List<String> sections() { return sections; }
    }

    static String s(long n, String un, String plusieurs) {
        return n + " " + (n > 1 ? plusieurs : un);
    }

    static Element ligne(Source s, String detail) {
        return new Element(s.intitule(), detail, s.id());
    }

    static Element rubrique(String libelle, String detail) {
        return new Element(libelle, detail, null);
    }

    static String jour(LocalDate d) {
        return JOUR.format(d);
    }

    static String cel(Source s, String cle) {
        return s.cellules().get(cle);
    }

    /** Accents, casse et ponctuation retirés. */
    static String norm(String v) {
        return Normalizer.normalize(v, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", " ").trim();
    }

    static boolean cinValide(String cin) {
        return cin != null && cin.trim().matches("\\d{8}");
    }

    static Optional<ResumeRapport> resume(Contexte ctx) {
        return ctx.toutes("F2").stream().map(Source::entite).filter(ResumeRapport.class::isInstance)
                .map(ResumeRapport.class::cast).findFirst();
    }

    static Optional<BudgetRapport> budget(Contexte ctx) {
        return ctx.toutes("F18").stream().map(Source::entite).filter(BudgetRapport.class::isInstance)
                .map(BudgetRapport.class::cast).findFirst();
    }

    static String vide(String s) {
        return s == null ? "" : s;
    }

    static String montant(BigDecimal v) {
        DecimalFormat f = new DecimalFormat("#,##0.###", DecimalFormatSymbols.getInstance(Locale.FRENCH));
        return f.format(v).replace(' ', ' ').replace(' ', ' ') + " TND";
    }

    // ─── Bloquants ─────────────────────────────────────────────────────────

    /** Dénomination, code, établissement, université et chef de la structure renseignés (F1). */
    @Component
    public static class PageDeGarde extends Base {
        public PageDeGarde() { super("PAGE_DE_GARDE", Niveau.BLOQUANT, List.of("F1")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            Map<String, String> identite = ctx.toutes("F1").stream().findFirst().map(Source::cellules).orElse(Map.of());
            return Rubriques.exiger("F1").completude().stream().filter(c -> identite.get(c.cle()) == null)
                    .map(c -> rubrique(c.message(), null)).toList();
        }

        @Override
        public String message(int n, String section) {
            return s(n, "information manque", "informations manquent") + " sur la page de garde";
        }
    }

    /** Colonnes obligatoires (complétude de la rubrique) renseignées ; F2 : trois textes ; F18 : rubriques et crédits alloués. */
    @Component
    public static class ChampObligatoire extends Base {
        public ChampObligatoire() {
            super("CHAMP_OBLIGATOIRE", Niveau.BLOQUANT, Rubriques.ORDRE.stream().filter(c -> !c.equals("F1")).toList());
        }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            if (ctx.neant(section)) return List.of();
            if (section.equals("F2")) {
                Optional<ResumeRapport> r = resume(ctx);
                if (r.isEmpty()) return null;
                Map<String, String> textes = Map.of("historique", vide(r.get().getHistorique()),
                        "thematiques", vide(r.get().getThematiques()), "bilan", vide(r.get().getBilan()));
                return Rubriques.exiger("F2").completude().stream().filter(c -> textes.get(c.cle()).isBlank())
                        .map(c -> rubrique(c.message(), null)).toList();
            }
            if (section.equals("F18")) {
                Optional<BudgetRapport> b = budget(ctx);
                if (b.isEmpty()) return null;
                if (b.get().getLignes().isEmpty()) return List.of(rubrique("Aucune rubrique budgétaire saisie", null));
                return b.get().getLignes().stream().filter(l -> vide(l.getRubrique()).isBlank() || l.getAlloue() == null)
                        .map(l -> rubrique(vide(l.getRubrique()).isBlank() ? "Rubrique sans intitulé" : l.getRubrique(),
                                "Crédits alloués manquants")).toList();
            }
            Set<String> ignores = new HashSet<>(Set.of("cin"));
            if (section.equals("F13")) ignores.add("directeurs");
            List<Rubriques.Completude> regles = Rubriques.exiger(section).completude().stream()
                    .filter(c -> !ignores.contains(c.cle())).toList();
            List<Element> out = new ArrayList<>();
            for (Source s : ctx.vivantes(section)) {
                List<String> manquants = regles.stream().filter(c -> c.cle().equals("fichier")
                        ? s.pieceJointe() == null && cel(s, "fichier") == null : cel(s, c.cle()) == null)
                        .map(Rubriques.Completude::message).toList();
                if (!manquants.isEmpty()) out.add(ligne(s, String.join(" · ", manquants)));
            }
            return out;
        }

        @Override
        public String message(int n, String section) {
            return FORMULAIRES.contains(section) ? s(n, "champ obligatoire est vide", "champs obligatoires sont vides")
                    : s(n, "ligne a", "lignes ont") + " un champ obligatoire vide";
        }
    }

    /** CIN composé de 8 chiffres, différent pour chaque personne de la rubrique. */
    @Component
    public static class Cin extends Base {
        public Cin() { super("CIN", Niveau.BLOQUANT, List.of("F4", "F5", "F6")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            List<Source> l = ctx.vivantes(section);
            Map<String, Long> vus = l.stream().map(s -> cel(s, "cin")).filter(ControlesStandard::cinValide)
                    .map(String::trim).collect(Collectors.groupingBy(c -> c, Collectors.counting()));
            List<Element> out = new ArrayList<>();
            for (Source s : l) {
                String c = cel(s, "cin");
                if (c == null) out.add(ligne(s, "CIN manquant"));
                else if (!cinValide(c)) out.add(ligne(s, "CIN invalide : 8 chiffres attendus"));
                else if (vus.getOrDefault(c.trim(), 0L) > 1)
                    out.add(ligne(s, "CIN en double (se termine par " + c.trim().substring(4) + ")"));
            }
            return out;
        }

        @Override
        public String message(int n, String section) {
            return s(n, "CIN est invalide ou en double", "CIN sont invalides ou en double");
        }
    }

    /** Au moins un auteur figure parmi les membres de l'année (F3 à F6). */
    @Component
    public static class PublicationAuteur extends Base {
        public PublicationAuteur() { super("PUBLICATION_AUTEUR", Niveau.BLOQUANT, List.of("F7", "F8", "F9")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            Set<String> equipe = new HashSet<>();
            for (String code : List.of("F3", "F4", "F5", "F6")) {
                ctx.toutes(code).forEach(s -> { if (cel(s, "nom") != null) equipe.add(norm(cel(s, "nom"))); });
            }
            if (equipe.isEmpty()) return null;
            return ctx.vivantes(section).stream().filter(s -> Arrays.stream(vide(cel(s, "auteurs")).split(",|;| et "))
                            .map(ControlesStandard::norm).filter(n -> !n.isEmpty()).noneMatch(equipe::contains))
                    .map(s -> ligne(s, cel(s, "auteurs") != null ? "Auteurs : " + cel(s, "auteurs") : "Aucun auteur renseigné"))
                    .toList();
        }

        @Override
        public String message(int n, String section) {
            return s(n, "publication n’a", "publications n’ont") + " aucun auteur membre du laboratoire";
        }
    }

    /** Chaque thèse soutenue a au moins un directeur. */
    @Component
    public static class TheseEncadrant extends Base {
        public TheseEncadrant() { super("THESE_ENCADRANT", Niveau.BLOQUANT, List.of("F13")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            return ctx.vivantes(section).stream().filter(s -> cel(s, "directeurs") == null)
                    .map(s -> ligne(s, "Directeur de thèse manquant")).toList();
        }

        @Override
        public String message(int n, String section) {
            return s(n, "thèse soutenue n’a", "thèses soutenues n’ont") + " pas de directeur de thèse";
        }
    }

    /** Historique, thématiques et bilan : 500 caractères au plus chacun. */
    @Component
    public static class ResumeLongueur extends Base {
        public ResumeLongueur() { super("RESUME_LONGUEUR", Niveau.BLOQUANT, List.of("F2")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            Optional<ResumeRapport> r = resume(ctx);
            if (r.isEmpty()) return null;
            Map<String, String> parties = new LinkedHashMap<>();
            parties.put("Historique", vide(r.get().getHistorique()));
            parties.put("Thématiques de recherche", vide(r.get().getThematiques()));
            parties.put("Bilan de l’année", vide(r.get().getBilan()));
            return parties.entrySet().stream().filter(e -> e.getValue().length() > LIMITE_RESUME)
                    .map(e -> rubrique(e.getKey(), e.getValue().length() + " caractères sur " + LIMITE_RESUME)).toList();
        }

        @Override
        public String message(int n, String section) {
            return s(n, "paragraphe dépasse", "paragraphes dépassent") + " " + LIMITE_RESUME + " caractères";
        }
    }

    /** Une rubrique sans ligne doit être marquée « Néant » pour figurer au rapport. */
    @Component
    public static class RubriqueVide extends Base {
        public RubriqueVide() { super("RUBRIQUE_VIDE", Niveau.BLOQUANT, TABLES); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            if (!ctx.toutes(section).isEmpty() || ctx.neant(section)) return List.of();
            return List.of(rubrique(section + " " + Rubriques.exiger(section).titre(), "Aucune ligne"));
        }

        @Override
        public String message(int n, String section) {
            return "La rubrique est vide et n’est pas marquée « Néant »";
        }
    }

    /** Aucune ligne « Soumis » : seules les lignes validées figurent au rapport. */
    @Component
    public static class LignesSoumises extends Base {
        public LignesSoumises() { super("LIGNES_SOUMISES", Niveau.BLOQUANT, Rubriques.ORDRE); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            return ctx.toutes(section).stream().filter(s -> "SOUMIS".equals(LignesRapportService.etat(s.entite())))
                    .map(s -> {
                        LocalDateTime le = ctx.suivi() == null ? null : ctx.suivi().dernier(s.id(), EvenementLigne.Type.SOUMIS);
                        String auteur = ctx.suivi() == null ? s.entite().getCreePar() : ctx.suivi().nom(s.entite().getCreePar());
                        return ligne(s, le != null ? "Soumis le " + jour(le.toLocalDate()) + " par " + auteur : "Saisi par " + auteur);
                    }).toList();
        }

        @Override
        public String message(int n, String section) {
            return s(n, "ligne attend", "lignes attendent") + " encore une validation";
        }
    }

    // ─── Avertissements ────────────────────────────────────────────────────

    /** Même DOI, ou même titre une fois les accents, la casse et la ponctuation retirés. */
    @Component
    public static class Doublon extends Base {
        public Doublon() { super("DOUBLON", Niveau.AVERTISSEMENT, List.of("F7", "F8", "F9")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            List<Source> l = ctx.vivantes(section);
            Map<String, List<Source>> groupes = new LinkedHashMap<>();
            for (Source s : l) {
                String doi = cel(s, "doi") == null ? null
                        : cel(s, "doi").toLowerCase(Locale.ROOT).replaceFirst("^https?://(dx\\.)?doi\\.org/", "").trim();
                if (doi != null && !doi.isEmpty()) groupes.computeIfAbsent("doi:" + doi, k -> new ArrayList<>()).add(s);
                if (cel(s, "titre") != null) groupes.computeIfAbsent("t:" + norm(cel(s, "titre")), k -> new ArrayList<>()).add(s);
            }
            Map<String, String> signales = new LinkedHashMap<>();
            groupes.forEach((k, g) -> {
                if (g.size() < 2) return;
                g.forEach(s -> signales.putIfAbsent(s.id(), k.startsWith("doi:") ? "Même DOI qu’une autre ligne"
                        : "Même titre qu’une autre ligne"));
            });
            return l.stream().filter(s -> signales.containsKey(s.id())).map(s -> ligne(s, signales.get(s.id()))).toList();
        }

        @Override
        public String message(int n, String section) {
            return s(n, "ligne semble", "lignes semblent") + " saisie" + (n > 1 ? "s" : "") + " deux fois";
        }
    }

    /** Pour chaque rubrique budgétaire : crédits engagés ≤ crédits alloués. */
    @Component
    public static class BudgetDepasse extends Base {
        public BudgetDepasse() { super("BUDGET_DEPASSE", Niveau.AVERTISSEMENT, List.of("F18")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            Optional<BudgetRapport> b = budget(ctx);
            if (b.isEmpty()) return null;
            List<Element> out = new ArrayList<>();
            for (LigneBudget l : b.get().getLignes()) {
                if (l.getAlloue() != null && l.getEngage() != null && l.getEngage().compareTo(l.getAlloue()) > 0) {
                    out.add(rubrique(l.getRubrique(), "Engagés " + montant(l.getEngage()) + " pour " + montant(l.getAlloue()) + " alloués"));
                }
            }
            return out;
        }

        @Override
        public String message(int n, String section) {
            return s(n, "rubrique budgétaire a", "rubriques budgétaires ont") + " plus de crédits engagés qu’alloués";
        }
    }

    /** Plus de 6 ans entre la première inscription et le 31/12 de l'année du rapport. */
    @Component
    public static class DoctoratDuree extends Base {
        public DoctoratDuree() { super("DOCTORAT_DUREE", Niveau.AVERTISSEMENT, List.of("F4")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            LocalDate fin = LocalDate.of(ctx.annee(), 12, 31);
            List<Element> out = new ArrayList<>();
            for (Source s : ctx.vivantes(section)) {
                if (!(s.entite() instanceof Doctorant d)) continue;
                LocalDate inscription = inscription(d.getDateInscription(), d.getAnneePremiereInscription());
                if (inscription == null) continue;
                long annees = (long) Math.floor(ChronoUnit.DAYS.between(inscription, fin) / 365.25);
                if (annees > DOCTORAT_ANNEES) {
                    out.add(ligne(s, "Inscrit le " + jour(inscription) + " : " + annees + " ans au 31/12/" + ctx.annee()));
                }
            }
            return out;
        }

        @Override
        public String message(int n, String section) {
            return s(n, "doctorant est inscrit", "doctorants sont inscrits") + " depuis plus de " + DOCTORAT_ANNEES + " ans";
        }
    }

    /** Date de soutenance postérieure à la date de première inscription (F13). */
    @Component
    public static class DatesThese extends Base {
        public DatesThese() { super("DATES_THESE", Niveau.AVERTISSEMENT, List.of("F13")); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            List<Element> out = new ArrayList<>();
            for (Source s : ctx.vivantes(section)) {
                if (!(s.entite() instanceof These t)) continue;
                Doctorant d = t.getDoctorant();
                LocalDate inscription = inscription(d == null ? null : d.getDateInscription(),
                        t.getAnneePremiereInscription() != null ? t.getAnneePremiereInscription()
                                : d == null ? null : d.getAnneePremiereInscription());
                LocalDate soutenance = t.getDateSoutenance() != null ? t.getDateSoutenance()
                        : t.getAnneeSoutenance() == null ? null : LocalDate.of(t.getAnneeSoutenance(), 12, 31);
                if (inscription != null && soutenance != null && soutenance.isBefore(inscription)) {
                    out.add(ligne(s, "Soutenance le " + jour(soutenance) + ", inscription le " + jour(inscription)));
                }
            }
            return out;
        }

        @Override
        public String message(int n, String section) {
            return s(n, "thèse a", "thèses ont") + " une date de soutenance antérieure à l’inscription";
        }
    }

    /** Écart d'au moins 50 % et 3 unités avec la valeur du rapport précédent. */
    @Component
    public static class Variation extends Base {
        public Variation() { super("VARIATION", Niveau.AVERTISSEMENT, LignesRecapitulatif.sections()); }

        @Override
        public List<Element> evaluer(String section, Contexte ctx) {
            if (ctx.precedent() == null || ctx.valeurs() == null) return null;
            List<Element> out = new ArrayList<>();
            for (LignesRecapitulatif.Ligne l : LignesRecapitulatif.TOUTES) {
                if (!l.section().equals(section)) continue;
                Long cur = ctx.valeurs().get(l.cle()), prev = ctx.precedent().get(l.cle());
                if (cur == null || prev == null) continue;
                long delta = cur - prev;
                double pct = prev == 0 ? Double.POSITIVE_INFINITY : Math.abs(delta) * 100.0 / prev;
                if (Math.abs(delta) < VARIATION_MIN || pct < VARIATION_PCT) continue;
                String rel = prev == 0 ? "" : " (" + (delta > 0 ? "+" : "−") + Math.round(pct) + " %)";
                out.add(rubrique(l.code() + " " + l.intitule(), cur + " en " + ctx.annee() + ", " + prev + " en "
                        + (ctx.annee() - 1) + rel));
            }
            return out;
        }

        @Override
        public String message(int n, String section) {
            return s(n, "indicateur varie", "indicateurs varient") + " fortement : à vérifier";
        }
    }

    /** Date d'inscription, sinon 1er janvier de l'année de première inscription. */
    static LocalDate inscription(LocalDate date, Integer anneePremiere) {
        if (date != null) return date;
        return anneePremiere == null ? null : LocalDate.of(anneePremiere, 1, 1);
    }
}
