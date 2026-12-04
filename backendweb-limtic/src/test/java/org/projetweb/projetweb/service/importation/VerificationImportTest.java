package org.projetweb.projetweb.service.importation;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.ImportDtos.ImportDtos.*;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;

/** Contrôles serveur de l'assistant d'import et passage aux colonnes d'Iheb. CIN fictifs uniquement. */
class VerificationImportTest {

    /** Base fictive : un chercheur « Leila Trabelsi », l'établissement « ISI El Manar », le CIN 90000002 déjà pris. */
    final VerificationImport.Referentiel base = new VerificationImport.Referentiel() {
        public boolean cinExiste(String cin) { return cin.equals("90000002"); }
        public boolean emailExiste(String email) { return email.equals("leila.trabelsi@demo.limtic.tn"); }
        public Optional<String> chercheurInconnu(String v) {
            return v.equalsIgnoreCase("Leila Trabelsi") ? Optional.empty()
                    : Optional.of("« " + v + " » ne correspond à aucun chercheur du laboratoire.");
        }
        public boolean etablissementConnu(String v) { return v.startsWith("ISI"); }
        public boolean axeConnu(String nom) { return nom.equals("Intelligence artificielle"); }
        public boolean gradeConnu(String grade) { return grade.equals("Maître Assistant"); }
    };

    static LigneImport ligne(int n, String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return new LigneImport(n, m);
    }

    static ImportRequest demande(String type, LigneImport... lignes) {
        return new ImportRequest("test.csv", false, List.of(new Tableau(type, null, Map.of(), List.of(lignes))), null);
    }

    static LigneImport doctorantValide(int n, String cin) {
        return ligne(n, "prenom", "Meriem", "nom", "Toumi", "cin", cin, "sujet", "Apprentissage fédéré",
                "directeurs", "Leila Trabelsi", "etablissement", "ISI, Université de Tunis El Manar",
                "dateInscription", "2024-10-15");
    }

    @Test
    void ligne_valide_prete() {
        Verification v = VerificationImport.verifier(demande("doctorants", doctorantValide(2, "00000011")), base);
        assertThat(v.lignesLues()).isEqualTo(1);
        assertThat(v.pretes()).isEqualTo(1);
        assertThat(v.problemes()).isEmpty();
    }

    @Test
    void controles_serveur() {
        Verification v = VerificationImport.verifier(demande("doctorants",
                doctorantValide(2, "00000011"),
                doctorantValide(3, "00000011"),                                     // CIN en double dans le fichier
                doctorantValide(4, "90000002"),                                     // CIN déjà en base
                ligne(5, "nomComplet", "Ali Ben Ali", "cin", "1234", "sujet", "S", "directeurs", "Mohamed Inconnu",
                        "etablissement", "Faculté inconnue", "dateInscription", "2024-02-30"),
                ligne(6, "prenom", "Sana", "nom", "Ayari", "cin", "00000016", "sujet", "S", "directeurs", "Leila Trabelsi",
                        "etablissement", "ISI", "dateInscription", "2024-10-01", "dateSoutenance", "2023-06-01")), base);
        assertThat(v.lignesLues()).isEqualTo(5);
        assertThat(v.erreurs()).isEqualTo(4);
        assertThat(v.pretes()).isEqualTo(1);
        List<String> messages = v.problemes().stream().map(p -> p.ligne() + " " + p.champ() + " : " + p.message()).toList();
        assertThat(messages).contains(
                "3 cin : CIN en double dans le fichier (doctorants ligne 2).",
                "4 cin : CIN déjà présent dans la base.",
                "5 cin : CIN invalide : 8 chiffres attendus.",
                "5 dateInscription : Date invalide : 2024-02-30 (AAAA-MM-JJ attendu, date réelle).",
                "5 directeurs : Directeur introuvable : « Mohamed Inconnu » ne correspond à aucun chercheur du laboratoire.",
                "6 dateSoutenance : La soutenance précède l'inscription.");
        assertThat(messages).anyMatch(m -> m.startsWith("5 etablissement : Établissement introuvable"));
        assertThat(messages).noneMatch(m -> m.startsWith("5 nom") || m.startsWith("5 prenom")); // nom complet découpé
    }

    @Test
    void doublon_en_base_avertissement_si_mise_a_jour_demandee() {
        ImportRequest r = new ImportRequest("t.csv", true, List.of(new Tableau("doctorants", null, Map.of(),
                List.of(doctorantValide(2, "90000002")))), null);
        Verification v = VerificationImport.verifier(r, base);
        assertThat(v.erreurs()).isZero();
        assertThat(v.avertissements()).isEqualTo(1);
    }

    @Test
    void chercheurs_obligatoires_email_grade_et_axes() {
        Verification v = VerificationImport.verifier(demande("chercheurs",
                ligne(2, "prenom", "Sami", "nom", "Ben Amor", "email", "sami@exemple", "grade", "PR", "etablissement", "ISI",
                        "axes", "Intelligence artificielle|Robotique"),
                ligne(3, "prenom", "Amel", "nom", "Kefi", "email", "leila.trabelsi@demo.limtic.tn", "grade", "MA",
                        "etablissement", "ISI", "axes", "Intelligence artificielle")), base);
        List<String> m = v.problemes().stream().map(p -> p.ligne() + " " + p.niveau() + " " + p.champ()).toList();
        assertThat(m).contains("2 ERREUR email", "2 ERREUR axes", "2 AVERTISSEMENT grade", "3 ERREUR email");
    }

    @Test
    void lignes_ignorees_et_type_non_pris_en_charge() {
        ImportRequest r = new ImportRequest("t.csv", false, List.of(new Tableau("doctorants", null, Map.of(),
                List.of(doctorantValide(2, "1")))), List.of(new LigneIgnoree("doctorants", 2)));
        assertThat(VerificationImport.verifier(r, base).problemes()).isEmpty();
        Verification p = VerificationImport.verifier(demande("publications", ligne(2, "titre", "X")), base);
        assertThat(p.problemes()).singleElement().satisfies(x -> assertThat(x.message()).contains("pas encore pris en charge"));
    }

    @Test
    void passage_aux_colonnes_d_iheb() {
        Map<String, String> d = VerificationImport.versIheb("doctorants", doctorantValide(2, "00 00 00 11").valeurs());
        assertThat(d).containsEntry("sujetThese", "Apprentissage fédéré").containsEntry("cin", "00000011")
                .containsEntry("directeurs", "Leila Trabelsi").containsEntry("dateInscription", "2024-10-15")
                .containsEntry("statut", "EN_COURS");
        Map<String, String> m = VerificationImport.versIheb("masteriens", ligne(2, "prenom", "Rim", "nom", "B", "cin", "00000021",
                "sujet", "S", "encadrant", "Leila Trabelsi", "coEncadrants", "Mehdi Gharbi", "dateInscription", "2025-10-01",
                "dateSoutenance", "2026-07-08").valeurs());
        assertThat(m).containsEntry("encadrants", "Leila Trabelsi|Mehdi Gharbi").containsEntry("anneePremiereInscription", "2025")
                .containsEntry("statut", "DIPLOME").containsEntry("sujetMemoire", "S");
        Map<String, String> c = VerificationImport.versIheb("chercheurs", ligne(2, "prenom", "Sami", "nom", "Ben Amor",
                "email", "s@x.tn", "grade", "MA", "etablissement", "ISI", "axes", "IA").valeurs());
        assertThat(c).containsEntry("grade", "Maître Assistant").containsEntry("institution", "ISI");
        Map<String, String> k = VerificationImport.versIheb("cadres", ligne(2, "prenom", "Hela", "nom", "Sassi", "cin", "00000031",
                "grade", "Ingénieur", "etablissement", "ISI", "dateRecrutement", "2022-09-01").valeurs());
        assertThat(k).containsEntry("dateEntree", "2022-09-01");
    }
}
