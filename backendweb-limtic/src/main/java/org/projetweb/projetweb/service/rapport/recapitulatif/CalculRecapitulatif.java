package org.projetweb.projetweb.service.rapport.recapitulatif;

import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.Masterien;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.service.rapport.LignesRapportService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Predicate;

/**
 * Calcul de référence du récapitulatif, même logique que {@code computeSummary} de {@code report-rules.ts} :
 * seules les lignes <b>validées</b> (VALIDE ou VERROUILLE) de l'année comptent ; une source indisponible donne
 * {@code null} (« — »), jamais 0. Fonctions pures (testées sur un jeu fictif).
 *
 * <p>Correspondances configurables : grade → corps par la table {@code grade_corps} d'Iheb (cellule « corps » de F3,
 * {@code /api/admin/grade-corps}) ; indexation → « publication impactée » par
 * {@link Correspondances#indexationsImpactees()} ({@code PUT /api/report/correspondances}).
 */
public final class CalculRecapitulatif {

    private CalculRecapitulatif() {}

    /** Élément compté, avec un lien vers sa ligne de rubrique. */
    public record Element(String ligne, String libelle) {}

    /** Valeur d'un indicateur et éléments comptés ; {@code valeur} nulle : source indisponible. */
    public record Valeur(Long valeur, List<Element> elements) {
        static Valeur indisponible() {
            return new Valeur(null, List.of());
        }
    }

    /** Correspondances ; {@code chapitresDisponibles} : les publications ont un type « chapitre ». */
    public record Correspondances(Set<String> indexationsImpactees, boolean chapitresDisponibles) {

        public static final List<String> INDEXATIONS_DEFAUT = List.of("Scopus", "Web of Science", "SJR");

        public boolean impactee(String indexation) {
            if (indexation == null) return false;
            String n = normaliser(indexation);
            return indexationsImpactees.stream().anyMatch(i -> n.contains(normaliser(i)));
        }
    }

    /** Valeurs des 16 indicateurs, dans l'ordre du tableau (clé = {@code SummaryKey} du front). */
    public static Map<String, Valeur> calculer(int annee, Map<String, List<Source>> lignes, Correspondances corr) {
        Map<String, Valeur> v = new LinkedHashMap<>();
        LocalDate debut = LocalDate.of(annee, 1, 1), fin = LocalDate.of(annee, 12, 31);

        v.put("corpsA", compter(lignes, "F3", s -> "A".equals(cel(s, "corps"))));
        v.put("corpsB", compter(lignes, "F3", s -> "B".equals(cel(s, "corps"))));
        v.put("doctorants", compter(lignes, "F4", s -> s.entite() instanceof Doctorant d
                && inscritAuPlusTard(d.getDateInscription(), d.getAnneePremiereInscription(), annee)
                && (d.getDateSoutenance() == null || !d.getDateSoutenance().isBefore(debut))));
        v.put("masteriens", compter(lignes, "F6", s -> s.entite() instanceof Masterien m
                && inscritAuPlusTard(null, m.getAnneePremiereInscription(), annee)
                && !(m.getStatut() == StatutMasterien.DIPLOME && m.getDateSoutenance() != null
                && m.getDateSoutenance().isBefore(debut))));
        v.put("cadres", compter(lignes, "F5", s -> commenceAuPlusTard(cel(s, "recrutement"), fin)));
        v.put("publications", publications(annee, lignes, corr));
        v.put("ouvrages", compter(lignes, "F8", s -> String.valueOf(annee).equals(cel(s, "annee"))));
        v.put("chapitres", corr.chapitresDisponibles()
                ? compter(lignes, "F9", s -> String.valueOf(annee).equals(cel(s, "annee"))) : Valeur.indisponible());
        v.put("brevets", compter(lignes, "F10", s -> dansAnnee(cel(s, "date"), annee)));
        v.put("obtentions", compter(lignes, "F11", s -> dansAnnee(cel(s, "date"), annee)));
        v.put("habilitations", compter(lignes, "F12", s -> dansAnnee(cel(s, "date"), annee)));
        v.put("theses", compter(lignes, "F13", s -> dansAnnee(cel(s, "soutenance"), annee)));
        v.put("masteres", compter(lignes, "F14", s -> dansAnnee(cel(s, "soutenance"), annee)));
        v.put("seminaires", compter(lignes, "F15", s -> dansAnnee(cel(s, "date"), annee)));
        v.put("conventions", compter(lignes, "F16", s -> (commenceAuPlusTard(cel(s, "debut"), fin)
                || (cel(s, "debut") == null && cel(s, "annee") != null && Integer.parseInt(cel(s, "annee")) <= annee))
                && pasFinieAvant(cel(s, "fin"), debut)));
        v.put("projets", compter(lignes, "F17", s -> commenceAuPlusTard(cel(s, "debut"), fin)
                && pasFinieAvant(cel(s, "fin"), debut)));
        return v;
    }

    /** Valeurs seules (clé → nombre ou {@code null}). */
    public static Map<String, Long> valeurs(Map<String, Valeur> v) {
        Map<String, Long> out = new LinkedHashMap<>();
        v.forEach((k, x) -> out.put(k, x.valeur()));
        return out;
    }

    public static boolean validee(Source s) {
        String e = LignesRapportService.etat(s.entite());
        return e.equals("VALIDE") || e.equals("VERROUILLE");
    }

    /**
     * II-1 : publications validées de l'année dont l'indexation est « impactée ». Sans aucune indexation renseignée
     * sur les publications de l'année, la nature est inconnue : {@code null} ; une rubrique vide compte 0.
     */
    private static Valeur publications(int annee, Map<String, List<Source>> lignes, Correspondances corr) {
        List<Source> l = lignes.getOrDefault("F7", List.of());
        if (!l.isEmpty() && l.stream().allMatch(s -> cel(s, "indexation") == null)) return Valeur.indisponible();
        return compter(lignes, "F7", s -> String.valueOf(annee).equals(cel(s, "annee")) && corr.impactee(cel(s, "indexation")));
    }

    private static Valeur compter(Map<String, List<Source>> lignes, String code, Predicate<Source> regle) {
        List<Source> l = lignes.get(code);
        if (l == null) return Valeur.indisponible();
        List<Element> e = l.stream().filter(CalculRecapitulatif::validee).filter(regle)
                .map(s -> new Element(s.id(), s.intitule())).toList();
        return new Valeur((long) e.size(), e);
    }

    /** Inscription au plus tard le 31/12 : date d'inscription, sinon année de première inscription. */
    static boolean inscritAuPlusTard(LocalDate date, Integer anneePremiere, int annee) {
        if (date != null) return !date.isAfter(LocalDate.of(annee, 12, 31));
        return anneePremiere != null && anneePremiere <= annee;
    }

    static boolean dansAnnee(String iso, int annee) {
        return iso != null && iso.startsWith(String.valueOf(annee));
    }

    static boolean commenceAuPlusTard(String iso, LocalDate fin) {
        return iso != null && iso.length() >= 10 && iso.substring(0, 10).compareTo(fin.toString()) <= 0;
    }

    static boolean pasFinieAvant(String iso, LocalDate debut) {
        return iso == null || iso.substring(0, Math.min(10, iso.length())).compareTo(debut.toString()) >= 0;
    }

    private static String cel(Source s, String cle) {
        return s.cellules().get(cle);
    }

    static String normaliser(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", " ").trim();
    }
}
