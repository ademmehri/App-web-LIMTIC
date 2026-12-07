package org.projetweb.projetweb.service.rapport;

import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.DetailControles;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.*;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.ControleIgnore;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.EvenementLigne;
import org.projetweb.projetweb.model.rapport.RubriqueCampagne;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Contexte;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.projetweb.projetweb.service.rapport.Rubriques.Rubrique;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport;
import org.projetweb.projetweb.service.rapport.controles.ControlesRapportService;
import org.projetweb.projetweb.service.rapport.controles.ExtracteurChiffresBilan;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.text.Normalizer;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * Rubriques et lignes d'une année : lecture (un chercheur ne voit que ses lignes), cycle de validation
 * (délégué au WorkflowService d'Iheb), file de validation, tâches, points d'attention et activité.
 */
@Service
public class RapportService {

    /** Seuil au-delà duquel une ligne soumise est signalée « en attente » (campaign-rules.ts). */
    public static final int JOURS_ATTENTE = 7;

    private static final DateTimeFormatter JOUR_MOIS = DateTimeFormatter.ofPattern("d MMM", Locale.FRENCH);

    private final LignesRapportService lignes;
    private final CampagneService campagnes;
    private final WorkflowService workflow;
    private final ControlesRapportService controles;
    private final ExtracteurChiffresBilan extracteur;
    private final JournalRapport journal;
    private final TransactionTemplate transaction;
    private final Clock horloge;

    public RapportService(LignesRapportService lignes, CampagneService campagnes, WorkflowService workflow,
                          ControlesRapportService controles, ExtracteurChiffresBilan extracteur,
                          JournalRapport journal, PlatformTransactionManager transactions, Optional<Clock> horloge) {
        this.lignes = lignes;
        this.campagnes = campagnes;
        this.workflow = workflow;
        this.controles = controles;
        this.extracteur = extracteur;
        this.journal = journal;
        this.transaction = new TransactionTemplate(transactions);
        this.horloge = horloge.orElse(Clock.systemDefaultZone());
    }

    // ─── Rubriques ─────────────────────────────────────────────────────────

    @Transactional
    public ProgressionRapport progression(int annee, Compte moi) {
        return lignes.progression(annee, moi);
    }

    @Transactional
    public ProgressionRapport marquerNeant(int annee, String code, NeantRequest r, Compte acteur) {
        campagnes.marquerNeant(annee, code, Boolean.TRUE.equals(r.neant()), r.motif(), acteur);
        return lignes.progression(annee, acteur);
    }

    @Transactional
    public List<Ligne> lignesRubrique(int annee, String code, boolean mine, Compte moi) {
        CampagneRapport campagne = lignes.campagne(annee);
        String rubrique = Rubriques.exiger(code).code();
        Contexte ctx = lignes.contexte(annee, moi);
        // Le responsable d'une rubrique en voit toutes les lignes (lecture) ; les actions restent à leur auteur.
        boolean responsable = !staff(moi) && estResponsable(campagne, rubrique, moi);
        return lignes.sources(annee, rubrique).stream()
                .filter(responsable ? s -> true : visible(ctx, mine)).map(s -> lignes.ligne(s, ctx)).toList();
    }

    /** Responsable désigné dans les paramètres de la campagne (slug « nom-prenom-12 », 12 = fiche chercheur). */
    boolean estResponsable(CampagneRapport campagne, String code, Compte moi) {
        if (campagne == null) return false;
        String slug = campagne.rubrique(code).map(r -> r.getResponsableSlug()).orElse(null);
        if (slug == null) return false;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d+)$").matcher(slug.trim());
        if (!m.find()) return false;
        long id = Long.parseLong(m.group(1));
        return workflow.chercheurDe(moi).map(x -> x == id).orElse(false);
    }

    // ─── Lignes ────────────────────────────────────────────────────────────

    @Transactional
    public Page<Enregistrement> enregistrements(int annee, boolean mine, String etat, String rubrique, String auteur,
                                                int page, int size, Compte moi) {
        lignes.campagne(annee);
        Contexte ctx = lignes.contexte(annee, moi);
        List<Enregistrement> tous = new ArrayList<>();
        lignes.toutes(annee).forEach((code, l) -> {
            if (rubrique != null && !rubrique.isBlank() && !rubrique.equalsIgnoreCase(code)) return;
            l.stream().filter(visible(ctx, mine)).map(s -> lignes.enregistrement(s, ctx))
                    .filter(e -> etat == null || etat.isBlank() || etat.equalsIgnoreCase(e.etat()))
                    .filter(e -> contient(e.auteur(), auteur))
                    .forEach(tous::add);
        });
        return paginer(tous, page, size);
    }

    @Transactional
    public DetailLigne detail(int annee, String id, Compte moi) {
        Source s = lignes.trouver(annee, id);
        Contexte ctx = lignes.contexte(annee, moi);
        verifierVisible(s, ctx);
        String doublon = lignes.sources(annee, s.code()).stream()
                .filter(x -> !x.id().equals(s.id()) && normaliser(x.intitule()).equals(normaliser(s.intitule())))
                .map(Source::id).findFirst().map(x -> "Même intitulé que la ligne " + x).orElse(null);
        return new DetailLigne(lignes.ligne(s, ctx), lignes.historique(s), doublon);
    }

    @Transactional
    public List<Evenement> historique(int annee, String id, Compte moi) {
        Source s = lignes.trouver(annee, id);
        verifierVisible(s, lignes.contexte(annee, moi));
        return lignes.historique(s);
    }

    /**
     * PATCH …/records/{id}/status : SOUMIS (auteur, ou administration), VALIDE, REJETE (motif obligatoire),
     * BROUILLON (retrait par l'auteur ; pour un autre compte, équivaut à un rejet motivé).
     */
    @Transactional
    public Ligne changerEtat(int annee, String id, String etat, String motif, Compte acteur) {
        appliquer(annee, id, etat, motif, acteur);
        return lignes.ligne(lignes.trouver(annee, id), lignes.contexte(annee, acteur));
    }

    /** POST …/records/bulk-status : chaque ligne dans sa propre transaction ; les refus sont listés. */
    public LotResultat changerEtatLot(int annee, LotRequest r, Compte acteur) {
        String etat = r.etat().toUpperCase(Locale.ROOT);
        if (!etat.equals("VALIDE") && !etat.equals("REJETE")) {
            throw new IllegalArgumentException("Traitement en lot : état VALIDE ou REJETE attendu.");
        }
        if (etat.equals("REJETE") && (r.motif() == null || r.motif().isBlank())) {
            throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
        }
        int traites = 0;
        List<ErreurLot> erreurs = new ArrayList<>();
        for (String id : new LinkedHashSet<>(r.ids())) {
            try {
                transaction.executeWithoutResult(t -> appliquer(annee, id, etat, r.motif(), acteur));
                traites++;
            } catch (RuntimeException e) {
                erreurs.add(new ErreurLot(id, e.getMessage()));
            }
        }
        journal.enregistrer(etat.equals("VALIDE") ? "VALIDATION_LOT" : "REJET_LOT", annee,
                traites + " lignes", acteur, r.motif(), false);
        return new LotResultat(traites, erreurs);
    }

    private void appliquer(int annee, String id, String etat, String motif, Compte acteur) {
        Source s = lignes.trouver(annee, id);
        String categorie = s.categorie();
        Long ref = s.entite().getId();
        switch (etat == null ? "" : etat.toUpperCase(Locale.ROOT)) {
            case "SOUMIS" -> workflow.soumettre(categorie, ref, acteur);
            case "VALIDE" -> workflow.valider(categorie, ref, acteur);
            case "REJETE" -> workflow.rejeter(categorie, ref, motif, acteur);
            case "BROUILLON" -> {
                if (workflow.estAuteur(s.entite(), acteur)) workflow.retirer(categorie, ref, acteur);
                else workflow.rejeter(categorie, ref, motif, acteur);
            }
            default -> throw new IllegalArgumentException("État inconnu : " + etat
                    + " (attendus : BROUILLON, SOUMIS, VALIDE, REJETE).");
        }
        journal.enregistrer("LIGNE_" + etat.toUpperCase(Locale.ROOT), annee, id, acteur, motif, false);
    }

    /** GET …/validation-queue?onglet=a-valider|valides|rejetes|tous&rubrique=&auteur=&axe=&q= */
    @Transactional
    public Page<Ligne> fileValidation(int annee, String onglet, String rubrique, String auteur, String axe, String q,
                                      int page, int size, Compte moi) {
        lignes.campagne(annee);
        Contexte ctx = lignes.contexte(annee, moi);
        Predicate<String> parOnglet = switch (onglet == null ? "a-valider" : onglet) {
            case "valides" -> e -> e.equals("VALIDE") || e.equals("VERROUILLE");
            case "rejetes" -> e -> e.equals("REJETE");
            case "tous" -> e -> true;
            default -> e -> e.equals("SOUMIS");
        };
        List<Ligne> out = new ArrayList<>();
        lignes.toutes(annee).forEach((code, l) -> {
            if (rubrique != null && !rubrique.isBlank() && !rubrique.equalsIgnoreCase(code)) return;
            for (Source s : l) {
                if (!contient(s.axe(), axe)) continue;
                Ligne x = lignes.ligne(s, ctx);
                if (parOnglet.test(x.etat()) && contient(x.auteur(), auteur) && contient(x.intitule(), q)) out.add(x);
            }
        });
        return paginer(out, page, size);
    }

    // ─── Contrôles, tâches, points d'attention, activité ───────────────────

    /** GET …/checks : résultat de chaque contrôle, rubrique par rubrique, avec les compteurs. */
    @Transactional
    public DetailControles controles(int annee) {
        return controles.detail(campagnes.etat(annee, null).analyse());
    }

    /** POST …/checks/run : nouvelle évaluation (le bilan F2 est de nouveau soumis à Ollama). */
    @Transactional
    public DetailControles relancerControles(int annee, Compte acteur) {
        extracteur.oublier();
        DetailControles d = controles(annee);
        journal.enregistrer("CONTROLES", annee, d.bloquants() + " bloquants, " + d.avertissements() + " avertissements",
                acteur, null, false);
        return d;
    }

    /**
     * PATCH …/checks/{id}/ignore : écarte un avertissement (motif de 10 caractères au moins) ou le rétablit
     * ({@code motif} nul). Un contrôle bloquant ne s'ignore jamais (403).
     */
    @Transactional
    public DetailControles ignorerControle(int annee, String id, String motif, Compte acteur) {
        CampagneRapport c = campagnes.exiger(annee);
        if (c.getEtape() == EtapeCampagne.CLOTUREE) {
            throw new RegleRapportException(GardeCampagne.CODE, "Campagne clôturée : rouvrez-la pour modifier les contrôles.");
        }
        String[] parts = id == null ? new String[0] : id.split(":", 2);
        ControleRapport k = parts.length != 2 ? null : controles.controle(parts[0])
                .filter(x -> x.sections().contains(parts[1])).orElse(null);
        if (k == null) throw new ResourceNotFoundException("Contrôle inconnu : " + id);
        if (k.niveau() == ControleRapport.Niveau.BLOQUANT) {
            throw new AccessDeniedException("Un contrôle bloquant ne peut pas être ignoré : corrigez les données.");
        }
        c.getControlesIgnores().removeIf(i -> i.getControleId().equals(id));
        if (motif != null) {
            String m = motif.trim();
            if (m.length() < 10) throw new IllegalArgumentException("Le motif doit compter au moins 10 caractères.");
            c.getControlesIgnores().add(new ControleIgnore(id, m, JournalRapport.nomAffiche(acteur), LocalDateTime.now(horloge)));
        }
        journal.enregistrer(motif == null ? "CONTROLE_RETABLI" : "CONTROLE_IGNORE", annee, id, acteur, motif, false);
        return controles(annee);
    }

    /** GET …/tasks : file de travail ligne par ligne (ReportTask). */
    @Transactional
    public List<TacheLigne> taches(int annee, Compte moi) {
        CampagneService.Etat e = campagnes.etat(annee, moi);
        Contexte ctx = lignes.contexte(annee, moi);
        boolean staff = staff(moi);
        List<TacheLigne> out = new ArrayList<>();
        e.lignes().forEach((code, l) -> {
            for (Source s : l) {
                boolean mienne = ctx.mienne(s.entite());
                if (!staff && !mienne) continue;
                Ligne x = lignes.ligne(s, ctx);
                switch (x.etat()) {
                    case "SOUMIS" -> {
                        if (staff && !mienne) out.add(new TacheLigne("valider-" + x.id(), "a-valider", code,
                                x.intitule(), "SOUMIS", x.soumisLe(), null, x.auteur()));
                    }
                    case "REJETE" -> {
                        if (mienne) out.add(new TacheLigne("rejet-" + x.id(), "rejets", code, x.intitule(),
                                "REJETE", x.creeLe(), x.motif(), x.auteur()));
                    }
                    case "BROUILLON" -> {
                        if (mienne) out.add(new TacheLigne("brouillon-" + x.id(), "mes-rubriques", code,
                                x.intitule(), "BROUILLON", x.creeLe(), null, x.auteur()));
                    }
                    default -> { }
                }
            }
        });
        if (staff) {
            for (ControleRapport.Resultat r : controles.executer(e.analyse(), false)) {
                if (!r.echec()) continue;
                for (ControleRapport.Element k : r.elements()) {
                    out.add(new TacheLigne(r.id() + (k.ligne() == null ? "" : ":" + k.ligne()), "controles", r.section(),
                            k.libelle(), r.niveau() == ControleRapport.Niveau.BLOQUANT ? "ERREUR" : "AVERTISSEMENT",
                            null, k.detail(), null));
                }
            }
        }
        return out;
    }

    /** GET …/my-tasks : tâches du compte connecté (campaignTasks du front). */
    @Transactional
    public List<TacheCampagne> mesTaches(int annee, Compte moi) {
        CampagneService.Etat e = campagnes.etat(annee, moi);
        CampagneRapport c = e.campagne();
        if (c.getEtape() == EtapeCampagne.CLOTUREE || c.getEtape() == EtapeCampagne.PREPARATION) return List.of();
        LocalDate echeance = c.getEtape() == EtapeCampagne.REVUE ? c.getFinRevue() : c.getFinSaisie();
        LocalDate aujourdhui = LocalDate.now(horloge);
        Contexte ctx = lignes.contexte(annee, moi);
        List<TacheCampagne> out = new ArrayList<>();

        List<Ligne> toutes = new ArrayList<>();
        e.lignes().values().forEach(l -> l.forEach(s -> toutes.add(lignes.ligne(s, ctx))));

        if (staff(moi)) {
            Map<String, List<Ligne>> soumises = toutes.stream().filter(x -> x.etat().equals("SOUMIS"))
                    .collect(Collectors.groupingBy(Ligne::code));
            for (Rubrique r : Rubriques.toutes()) {
                List<Ligne> l = soumises.get(r.code());
                if (l == null) continue;
                long plusAncienne = l.stream().filter(x -> x.soumisLe() != null)
                        .mapToLong(x -> ChronoUnit.DAYS.between(x.soumisLe().toLocalDate(), aujourdhui)).max().orElse(0);
                out.add(new TacheCampagne("valider-" + r.code(), "Valider " + r.unite(l.size()) + " (" + r.code() + ")",
                        plusAncienne > 0 ? "La plus ancienne attend depuis " + RegleCampagne.nombre(plusAncienne, "jour", "jours")
                                : "Soumises aujourd’hui", "A_FAIRE", echeance, r.code()));
            }
        }
        List<Ligne> miennes = toutes.stream().filter(Ligne::mienne).toList();
        List<Ligne> brouillons = miennes.stream().filter(x -> x.etat().equals("BROUILLON")).toList();
        List<Ligne> rejetees = miennes.stream().filter(x -> x.etat().equals("REJETE")).toList();
        if (!brouillons.isEmpty() && c.getEtape() == EtapeCampagne.SAISIE) {
            out.add(new TacheCampagne("soumettre", "Soumettre " + RegleCampagne.nombre(brouillons.size(), "brouillon", "brouillons"),
                    "Vos lignes ne sont pas encore transmises pour validation", "EN_COURS", c.getFinSaisie(), null));
        }
        if (!rejetees.isEmpty()) {
            Ligne r = rejetees.get(0);
            out.add(new TacheCampagne("corriger", "Corriger " + RegleCampagne.nombre(rejetees.size(), "ligne rejetée", "lignes rejetées"),
                    r.motif() != null ? r.motif() : "Motif indiqué sur chaque ligne", "A_FAIRE", echeance, r.code()));
        }
        String moiNom = normaliser(JournalRapport.nomAffiche(moi));
        String moiInverse = moi == null ? "" : normaliser((moi.getNom() == null ? "" : moi.getNom()) + " "
                + (moi.getPrenom() == null ? "" : moi.getPrenom()));
        for (Progression s : e.sections()) {
            if (s.responsable() == null || moiNom.isEmpty()) continue;
            String resp = normaliser(s.responsable().nom());
            if (!resp.equals(moiNom) && !resp.equals(moiInverse)) continue;
            Rubrique def = Rubriques.exiger(s.code());
            boolean fait = RegleCampagne.terminee(s);
            String titre = s.code().equals("F2") ? "Compléter le résumé F2"
                    : s.code().equals("F18") ? "Saisir le budget F18" + (c.getArreteBudget() != null
                    ? " avant l’arrêté du " + JOUR_MOIS.format(c.getArreteBudget()) : "")
                    : "Compléter la rubrique " + s.code();
            out.add(new TacheCampagne("rubrique-" + s.code(), fait ? def.titre() + " (" + s.code() + ") complète" : titre,
                    fait ? (s.neant() ? "Marquée « Néant » cette année" : "Toutes les lignes sont validées")
                            : s.validees() + " sur " + s.total() + " lignes validées · " + def.titre(),
                    fait ? "FAIT" : s.total() > 0 ? "EN_COURS" : "A_FAIRE",
                    fait ? null : s.code().equals("F18") ? c.getArreteBudget() : echeance, s.code()));
        }
        out.sort(Comparator.<TacheCampagne>comparingInt(t -> t.etat().equals("FAIT") ? 1 : 0)
                .thenComparing(t -> t.echeance() == null ? LocalDate.MAX : t.echeance()));
        return out;
    }

    /** GET …/alerts : points calculés à partir des données ; seuls les nombres non nuls sont renvoyés. */
    @Transactional
    public List<PointAttention> pointsAttention(int annee) {
        CampagneService.Etat e = campagnes.etat(annee, null);
        Contexte ctx = lignes.contexte(annee, null);
        Map<String, List<Source>> l = e.lignes();
        List<PointAttention> out = new ArrayList<>();

        long sansEtab = l.get("F4").stream().filter(s -> s.cellules().get("etablissement") == null).count();
        ajouter(out, new PointAttention("doctorants-etablissement", "Doctorants sans établissement",
                "Établissement d’inscription manquant (F4)", sansEtab));
        long sansAuteur = l.get("F7").stream().filter(s -> s.cellules().get("auteurs") == null).count();
        ajouter(out, new PointAttention("publications-auteur", "Publications sans auteur du laboratoire",
                "Publications " + annee + " sans membre du LIMTIC parmi les auteurs", sansAuteur));

        long d = cinInvalides(l.get("F4")), m = cinInvalides(l.get("F6")), k = cinInvalides(l.get("F5"));
        List<String> parts = new ArrayList<>();
        if (d > 0) parts.add(RegleCampagne.nombre(d, "doctorant", "doctorants"));
        if (m > 0) parts.add(RegleCampagne.nombre(m, "mastérien", "mastériens"));
        if (k > 0) parts.add(RegleCampagne.nombre(k, "cadre", "cadres"));
        ajouter(out, new PointAttention("cin", "CIN manquants ou invalides", String.join(", ", parts), d + m + k));

        List<String> orphelines = Rubriques.ORDRE.stream().filter(code -> {
            Optional<RubriqueCampagne> r = e.campagne().rubrique(code);
            return r.isEmpty() || (r.get().getResponsableNom() == null && !r.get().isNeant());
        }).toList();
        ajouter(out, new PointAttention("rubriques-responsable", "Rubriques sans responsable",
                orphelines.isEmpty() ? "" : RegleCampagne.codes(orphelines), orphelines.size()));

        LocalDateTime seuil = LocalDateTime.now(horloge).minusDays(JOURS_ATTENTE);
        long enAttente = l.values().stream().flatMap(List::stream)
                .filter(s -> "SOUMIS".equals(LignesRapportService.etat(s.entite())))
                .map(s -> ctx.dernier(s.id(), EvenementLigne.Type.SOUMIS))
                .filter(t -> t != null && t.isBefore(seuil)).count();
        ajouter(out, new PointAttention("soumis-7j", "Lignes soumises depuis plus de " + JOURS_ATTENTE + " jours",
                "En attente de validation ou de rejet", enAttente));
        return out;
    }

    /** GET …/activity : soumissions (« saisies ») et validations par semaine depuis l'ouverture. */
    @Transactional
    public List<Semaine> activite(int annee) {
        CampagneRapport c = campagnes.exiger(annee);
        Contexte ctx = lignes.contexte(annee, null);
        LocalDate debut = (c.getOuverture() != null ? c.getOuverture()
                : c.getCreeLe() != null ? c.getCreeLe().toLocalDate() : LocalDate.now(horloge))
                .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate fin = c.getCloture() != null ? c.getCloture() : LocalDate.now(horloge);
        List<EvenementLigne> evenements = ctx.evenementsAnnee();
        List<Semaine> out = new ArrayList<>();
        int n = 1;
        for (LocalDate lundi = debut; !lundi.isAfter(fin); lundi = lundi.plusWeeks(1), n++) {
            LocalDateTime de = lundi.atStartOfDay(), a = lundi.plusWeeks(1).atStartOfDay();
            long saisies = 0, validations = 0;
            for (EvenementLigne ev : evenements) {
                if (ev.getDate().isBefore(de) || !ev.getDate().isBefore(a)) continue;
                if (ev.getType() == EvenementLigne.Type.SOUMIS) saisies++;
                if (ev.getType() == EvenementLigne.Type.VALIDE && ev.getMotif() == null) validations++;
            }
            out.add(new Semaine(n, lundi, saisies, validations));
        }
        return out;
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    public static boolean staff(Compte c) {
        return c != null && c.getRole() != null && c.getRole().estStaff();
    }

    /** Un chercheur ne voit que ses lignes, quel que soit {@code mine}. */
    private Predicate<Source> visible(Contexte ctx, boolean mine) {
        boolean seulementMiennes = mine || !staff(ctx.moi);
        return s -> !seulementMiennes || ctx.mienne(s.entite());
    }

    private void verifierVisible(Source s, Contexte ctx) {
        if (!staff(ctx.moi) && !ctx.mienne(s.entite())) {
            throw new AccessDeniedException("Cette ligne n'est visible que par son auteur et l'administration.");
        }
    }

    private static long cinInvalides(List<Source> l) {
        return l.stream().map(s -> s.cellules().get("cin")).filter(c -> c == null || !c.trim().matches("\\d{8}")).count();
    }

    private static void ajouter(List<PointAttention> out, PointAttention p) {
        if (p.nombre() > 0) out.add(p);
    }

    private static boolean contient(String valeur, String filtre) {
        if (filtre == null || filtre.isBlank()) return true;
        return valeur != null && normaliser(valeur).contains(normaliser(filtre));
    }

    static String normaliser(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).trim()
                .replaceAll("\\s+", " ");
    }

    private static <T> Page<T> paginer(List<T> tous, int page, int size) {
        int taille = Math.max(1, Math.min(size, 1000));
        int p = Math.max(0, page);
        int de = Math.min(tous.size(), p * taille);
        return new Page<>(tous.subList(de, Math.min(tous.size(), de + taille)), tous.size(), p, taille);
    }
}
