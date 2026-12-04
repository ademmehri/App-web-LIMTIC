package org.projetweb.projetweb.service.rapport.recapitulatif;

import java.util.List;
import java.util.Optional;

/**
 * Tableau récapitulatif du rapport (I-1 à III-3) : code, partie, intitulé, indicateur, rubrique source et règle
 * de calcul. Même contenu que {@code SUMMARY_LINES} ({@code report-sections.config.ts}) et {@code SUMMARY_RULES}
 * ({@code report-rules.ts}) du front, vérifié par {@code RubriquesCoherenceTest} : modifier les trois ensemble.
 */
public final class LignesRecapitulatif {

    private LignesRecapitulatif() {}

    /**
     * @param origine rapport-2025 (code relevé dans le modèle 2025) ou a-confirmer
     */
    public record Ligne(String code, String partie, String intitule, String cle, String section, String origine,
                        String regle) {}

    public static final List<Ligne> TOUTES = List.of(
            new Ligne("I-1", "I", "Corps A", "corpsA", "F3", "rapport-2025",
                    "Enseignants-chercheurs actifs au 31/12 dont le grade est Professeur, Maître de conférences ou Maître technologue."),
            new Ligne("I-2", "I", "Corps B", "corpsB", "F3", "rapport-2025",
                    "Enseignants-chercheurs actifs au 31/12 dont le grade est Maître-assistant, Technologue ou Assistant."),
            new Ligne("I-3", "I", "Doctorants", "doctorants", "F4", "rapport-2025",
                    "Doctorants inscrits au plus tard le 31/12 et non soutenus avant le 1er janvier de l’année."),
            new Ligne("I-4", "I", "Étudiants en mastère", "masteriens", "F6", "rapport-2025",
                    "Mastériens inscrits au plus tard le 31/12 et non diplômés avant le 1er janvier de l’année."),
            new Ligne("I-5", "I", "Cadres équivalents assistant", "cadres", "F5", "rapport-2025",
                    "Cadres équivalents assistant actifs, recrutés au plus tard le 31/12."),
            new Ligne("II-1", "II", "Publications impactées", "publications", "F7", "rapport-2025",
                    "Articles de revue de l’année, validés, publiés dans une revue indexée (classement renseigné)."),
            new Ligne("II-2", "II", "Ouvrages", "ouvrages", "F8", "rapport-2025",
                    "Ouvrages validés dont l’année d’édition est l’année du rapport."),
            new Ligne("II-3", "II", "Chapitres d’ouvrage", "chapitres", "F9", "rapport-2025",
                    "Chapitres d’ouvrage de l’année, validés."),
            new Ligne("II-4", "II", "Brevets", "brevets", "F10", "a-confirmer",
                    "Brevets validés dont la date (dépôt, publication ou délivrance) est dans l’année."),
            new Ligne("II-5", "II", "Obtentions végétales", "obtentions", "F11", "a-confirmer",
                    "Certificats d’obtention végétale validés, enregistrés dans l’année."),
            new Ligne("II-6", "II", "Habilitations universitaires", "habilitations", "F12", "a-confirmer",
                    "Habilitations universitaires et agrégations validées, obtenues dans l’année."),
            new Ligne("II-7", "II", "Thèses soutenues", "theses", "F13", "a-confirmer",
                    "Doctorants dont la date de soutenance est dans l’année."),
            new Ligne("II-8", "II", "Mastères soutenus", "masteres", "F14", "a-confirmer",
                    "Mastériens dont la date de soutenance est dans l’année."),
            new Ligne("III-1", "III", "Séminaires et journées organisés", "seminaires", "F15", "a-confirmer",
                    "Séminaires, journées, conférences et ateliers organisés par le laboratoire et débutant dans l’année (soutenances exclues)."),
            new Ligne("III-2", "III", "Conventions", "conventions", "F16", "a-confirmer",
                    "Conventions signées au plus tard le 31/12 et en vigueur pendant l’année."),
            new Ligne("III-3", "III", "Projets de recherche", "projets", "F17", "a-confirmer",
                    "Projets en cours pendant l’année : début au plus tard le 31/12, fin non renseignée ou à partir du 1er janvier."));

    public static Optional<Ligne> parCle(String cle) {
        return TOUTES.stream().filter(l -> l.cle().equals(cle)).findFirst();
    }

    /** Rubriques sources, dans l'ordre du tableau (sans doublon). */
    public static List<String> sections() {
        return TOUTES.stream().map(Ligne::section).distinct().toList();
    }
}
