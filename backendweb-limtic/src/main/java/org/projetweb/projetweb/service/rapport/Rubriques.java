package org.projetweb.projetweb.service.rapport;

import java.util.*;

/**
 * Configuration des 18 rubriques du rapport d'activité (modèle 2025) : code, intitulé, groupe, source des
 * données, colonnes du tableau et règles de complétude. Même contenu que
 * {@code webfront-limtic/src/app/report/report-sections.config.ts} (vérifié par {@code RubriquesCoherenceTest}) :
 * toute modification se fait dans les deux fichiers.
 */
public final class Rubriques {

    private Rubriques() {}

    public enum Groupe { structure, effectifs, production, formation, ouverture, budget }

    /** {@code site} : données déjà gérées sur le site ; {@code saisie} : rubrique propre au rapport. */
    public enum TypeSource { site, saisie }

    /** {@code table} : une ligne par élément ; {@code form} : formulaire unique (F1, F2, F18). */
    public enum Disposition { table, form }

    public record Colonne(String key, String label, String kind) {}

    public record Completude(String cle, String message) {}

    public record Source(TypeSource kind, String entity, String filtre) {}

    /**
     * @param categorie catégorie du WorkflowService qui porte le cycle de validation des lignes
     * @param origine   rapport-2025, cahier-des-charges ou a-confirmer (colonnes à vérifier sur le rapport 2025)
     */
    public record Rubrique(String code, String titre, String titreCourt, Groupe groupe, Disposition disposition,
                           Source source, String origine, List<Colonne> colonnes, List<Completude> completude,
                           String uniteSingulier, String unitePluriel, String categorie) {

        public boolean liee() {
            return source.kind() == TypeSource.site;
        }

        public String unite(long n) {
            return n + " " + (n > 1 ? unitePluriel : uniteSingulier);
        }
    }

    public static final String LIGNES_RAPPORT = "lignes-rapport";

    private static final Map<String, Rubrique> PAR_CODE = new LinkedHashMap<>();

    private static Source site(String entity, String filtre) {
        return new Source(TypeSource.site, entity, filtre);
    }

    private static final Source SAISIE = new Source(TypeSource.saisie, null, null);

    private static Colonne c(String key, String label) {
        return new Colonne(key, label, "text");
    }

    private static Colonne c(String key, String label, String kind) {
        return new Colonne(key, label, kind);
    }

    private static Completude k(String cle, String message) {
        return new Completude(cle, message);
    }

    private static void def(String code, String titre, String court, Groupe g, Disposition d, Source s, String origine,
                            List<Colonne> colonnes, List<Completude> completude, String un, String plusieurs,
                            String categorie) {
        PAR_CODE.put(code, new Rubrique(code, titre, court, g, d, s, origine, colonnes, completude, un, plusieurs,
                categorie));
    }

    static {
        def("F1", "Identité de la structure", "Identité", Groupe.structure, Disposition.form,
                site("parametres", "Paramètres en vigueur"), "a-confirmer",
                List.of(c("denomination", "Dénomination"), c("code", "Code"), c("etablissement", "Établissement de rattachement"),
                        c("universite", "Université"), c("chef", "Chef de la structure"), c("telephone", "Téléphone"),
                        c("email", "E-mail"), c("adresse", "Adresse")),
                List.of(k("denomination", "Dénomination manquante"), k("code", "Code de la structure manquant"),
                        k("etablissement", "Établissement manquant"), k("universite", "Université manquante"),
                        k("chef", "Chef de la structure non désigné")),
                "fiche d’identité", "fiches d’identité", LIGNES_RAPPORT);
        def("F2", "Résumé", "Résumé", Groupe.structure, Disposition.form, SAISIE, "a-confirmer",
                List.of(c("historique", "Historique"), c("thematiques", "Thématiques de recherche"), c("bilan", "Bilan de l’année")),
                List.of(k("historique", "Historique à rédiger"), k("thematiques", "Thématiques à rédiger"), k("bilan", "Bilan à rédiger")),
                "résumé", "résumés", "resumes");
        def("F3", "Enseignants-chercheurs", "Enseignants-chercheurs", Groupe.effectifs, Disposition.table,
                site("chercheurs", "Chercheurs actifs au 31/12"), "a-confirmer",
                List.of(c("nom", "Nom et prénom"), c("grade", "Grade"), c("corps", "Corps"),
                        c("etablissement", "Établissement"), c("universite", "Université")),
                List.of(k("grade", "Grade manquant"), k("etablissement", "Établissement manquant"), k("universite", "Université manquante")),
                "enseignant-chercheur", "enseignants-chercheurs", "chercheurs");
        def("F4", "Doctorants", "Doctorants", Groupe.effectifs, Disposition.table,
                site("doctorants", "Inscrits pendant l’année"), "rapport-2025",
                List.of(c("nom", "Nom et prénom"), c("cin", "CIN", "cin"), c("etablissement", "Établissement"),
                        c("universite", "Université")),
                List.of(k("cin", "CIN manquant ou invalide"), k("etablissement", "Établissement manquant"), k("universite", "Université manquante")),
                "doctorant", "doctorants", "doctorants");
        def("F5", "Cadres équivalents assistant", "Cadres", Groupe.effectifs, Disposition.table,
                site("cadres", "En poste au 31/12"), "a-confirmer",
                List.of(c("nom", "Nom et prénom"), c("cin", "CIN", "cin"), c("grade", "Grade"),
                        c("etablissement", "Établissement"), c("recrutement", "Date de recrutement", "date")),
                List.of(k("cin", "CIN manquant ou invalide"), k("grade", "Grade manquant"), k("etablissement", "Établissement manquant")),
                "cadre", "cadres", "cadres");
        def("F6", "Étudiants en mastère", "Mastériens", Groupe.effectifs, Disposition.table,
                site("masteriens", "Inscrits pendant l’année"), "a-confirmer",
                List.of(c("nom", "Nom et prénom"), c("cin", "CIN", "cin"), c("etablissement", "Établissement"),
                        c("universite", "Université"), c("encadrant", "Encadrant")),
                List.of(k("cin", "CIN manquant ou invalide"), k("etablissement", "Établissement manquant"), k("encadrant", "Encadrant manquant")),
                "mastérien", "mastériens", "masteriens");
        def("F7", "Publications impactées et indexées", "Publications indexées", Groupe.production, Disposition.table,
                site("publications", "Articles de revue indexée parus dans l’année"), "a-confirmer",
                List.of(c("auteurs", "Auteurs", "persons"), c("titre", "Titre"), c("revue", "Revue"),
                        c("annee", "Année", "year"), c("indexation", "Indexation"), c("doi", "DOI")),
                List.of(k("revue", "Revue manquante"), k("indexation", "Indexation à préciser"), k("doi", "DOI manquant")),
                "publication", "publications", LIGNES_RAPPORT);
        def("F8", "Ouvrages", "Ouvrages", Groupe.production, Disposition.table, SAISIE, "cahier-des-charges",
                List.of(c("titre", "Titre"), c("auteurs", "Auteurs", "persons"), c("editeur", "Éditeur"),
                        c("edition", "Édition"), c("annee", "Année", "year"), c("isbn", "ISBN")),
                List.of(k("titre", "Titre manquant"), k("auteurs", "Auteurs manquants"), k("editeur", "Éditeur manquant"),
                        k("annee", "Année manquante"), k("isbn", "ISBN manquant")),
                "ouvrage", "ouvrages", "ouvrages");
        def("F9", "Chapitres d’ouvrage", "Chapitres", Groupe.production, Disposition.table,
                site("publications", "Chapitres parus dans l’année"), "a-confirmer",
                List.of(c("auteurs", "Auteurs", "persons"), c("titre", "Titre du chapitre"), c("ouvrage", "Ouvrage"),
                        c("editeur", "Éditeur"), c("annee", "Année", "year")),
                List.of(k("ouvrage", "Ouvrage manquant"), k("editeur", "Éditeur manquant")),
                "chapitre", "chapitres", LIGNES_RAPPORT);
        def("F10", "Brevets", "Brevets", Groupe.production, Disposition.table, SAISIE, "cahier-des-charges",
                List.of(c("titre", "Titre"), c("inventeurs", "Inventeurs", "persons"), c("numero", "Numéro de dépôt"),
                        c("date", "Date", "date"), c("office", "Office"), c("statut", "Statut")),
                List.of(k("titre", "Titre manquant"), k("inventeurs", "Inventeurs manquants"), k("numero", "Numéro de dépôt manquant"),
                        k("date", "Date manquante"), k("office", "Office manquant")),
                "brevet", "brevets", "brevets");
        def("F11", "Obtentions végétales", "Obtentions végétales", Groupe.production, Disposition.table, SAISIE,
                "cahier-des-charges",
                List.of(c("denomination", "Dénomination"), c("espece", "Espèce"), c("obtenteurs", "Obtenteurs", "persons"),
                        c("numero", "Numéro"), c("date", "Date", "date")),
                List.of(k("denomination", "Dénomination manquante"), k("espece", "Espèce manquante"), k("numero", "Numéro manquant"),
                        k("date", "Date manquante")),
                "obtention végétale", "obtentions végétales", "obtentions");
        def("F12", "Habilitations", "Habilitations", Groupe.effectifs, Disposition.table, SAISIE, "cahier-des-charges",
                List.of(c("chercheur", "Nom et prénom"), c("type", "Type"), c("date", "Date", "date"),
                        c("etablissement", "Établissement")),
                List.of(k("chercheur", "Chercheur manquant"), k("type", "Type manquant"), k("date", "Date manquante"),
                        k("etablissement", "Établissement manquant")),
                "habilitation", "habilitations", "habilitations");
        def("F13", "Thèses soutenues", "Thèses soutenues", Groupe.formation, Disposition.table,
                site("doctorants", "Soutenus pendant l’année"), "a-confirmer",
                List.of(c("nom", "Nom et prénom"), c("sujet", "Sujet de thèse"), c("directeurs", "Directeur(s)", "persons"),
                        c("soutenance", "Date de soutenance", "date"), c("etablissement", "Établissement")),
                List.of(k("directeurs", "Directeur manquant"), k("soutenance", "Date de soutenance manquante"),
                        k("etablissement", "Établissement manquant")),
                "thèse", "thèses", "theses");
        def("F14", "Mastères soutenus", "Mastères soutenus", Groupe.formation, Disposition.table,
                site("masteriens", "Diplômés pendant l’année"), "a-confirmer",
                List.of(c("nom", "Nom et prénom"), c("sujet", "Sujet du mémoire"), c("encadrant", "Encadrant"),
                        c("soutenance", "Date de soutenance", "date"), c("etablissement", "Établissement")),
                List.of(k("encadrant", "Encadrant manquant"), k("soutenance", "Date de soutenance manquante")),
                "mastère", "mastères", "masters-soutenus");
        def("F15", "Séminaires et journées organisés", "Séminaires et journées", Groupe.ouverture, Disposition.table,
                site("evenements", "Organisés par le laboratoire pendant l’année"), "a-confirmer",
                List.of(c("intitule", "Intitulé"), c("type", "Type"), c("date", "Date", "date"), c("lieu", "Lieu")),
                List.of(k("date", "Date manquante"), k("lieu", "Lieu manquant")),
                "événement", "événements", LIGNES_RAPPORT);
        def("F16", "Conventions", "Conventions", Groupe.ouverture, Disposition.table, SAISIE, "cahier-des-charges",
                List.of(c("annee", "Année", "year"), c("reference", "Référence"), c("type", "Type"),
                        c("partenaire", "Partenaire"), c("pays", "Pays"), c("objet", "Objet"),
                        c("debut", "Début", "date"), c("fin", "Fin", "date"), c("fichier", "Convention", "file")),
                List.of(k("reference", "Référence manquante"), k("type", "Type manquant"), k("partenaire", "Partenaire manquant"),
                        k("pays", "Pays manquant"), k("objet", "Objet manquant"), k("debut", "Date de début manquante"),
                        k("fichier", "Convention signée manquante")),
                "convention", "conventions", LIGNES_RAPPORT);
        def("F17", "Projets", "Projets", Groupe.ouverture, Disposition.table,
                site("projets", "En cours pendant l’année"), "a-confirmer",
                List.of(c("intitule", "Intitulé"), c("acronyme", "Acronyme"), c("coordinateur", "Coordinateur"),
                        c("financement", "Financement"), c("debut", "Début", "date"), c("fin", "Fin", "date")),
                List.of(k("coordinateur", "Coordinateur manquant"), k("financement", "Financement manquant"),
                        k("debut", "Date de début manquante")),
                "projet", "projets", LIGNES_RAPPORT);
        def("F18", "Budget", "Budget", Groupe.budget, Disposition.form, SAISIE, "a-confirmer",
                List.of(c("rubrique", "Rubrique budgétaire"), c("alloue", "Crédits alloués (TND)", "money"),
                        c("engage", "Crédits engagés (TND)", "money"), c("reliquat", "Reliquat (TND)", "money")),
                List.of(k("lignes", "Aucune rubrique budgétaire saisie")),
                "ligne de budget", "lignes de budget", "budgets");
    }

    /** Ordre du document transmis à la DGRS (F1 à F18). */
    public static final List<String> ORDRE = List.of("F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10",
            "F11", "F12", "F13", "F14", "F15", "F16", "F17", "F18");

    /** Rubriques dans l'ordre du document. */
    public static List<Rubrique> toutes() {
        return ORDRE.stream().map(PAR_CODE::get).toList();
    }

    public static Optional<Rubrique> trouver(String code) {
        return Optional.ofNullable(code == null ? null : PAR_CODE.get(code.toUpperCase(Locale.ROOT)));
    }

    public static Rubrique exiger(String code) {
        return trouver(code).orElseThrow(() -> new IllegalArgumentException(
                "Rubrique inconnue : " + code + " (attendues : F1 à F18)."));
    }
}
