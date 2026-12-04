package org.projetweb.projetweb.service.rapport.generation;

import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.BudgetRapport;
import org.projetweb.projetweb.model.rapport.LigneBudget;
import org.projetweb.projetweb.model.rapport.ResumeRapport;
import org.projetweb.projetweb.model.rapport.RubriqueCampagne;
import org.projetweb.projetweb.service.rapport.JeuFictif;
import org.projetweb.projetweb.service.rapport.LignesRapportService;
import org.projetweb.projetweb.service.rapport.recapitulatif.CalculRecapitulatif;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.projetweb.projetweb.service.site.ParametresService;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Rapport complet (Word, Excel, PDF) produit à partir des personnes des données de démonstration
 * ({@code DonneesDemoLoader}, CIN fictifs 9000000x à 9300000x). Les fichiers sont écrits dans
 * {@code target/rapport-demo/} pour être ouverts à la main.
 */
class RapportDemonstrationTest {

    static final Path SORTIE = Path.of("target", "rapport-demo");
    static final int N = JeuFictif.ANNEE;

    JeuFictif jeu;
    ConstructeurDocument constructeur;

    @BeforeEach
    void donneesDeDemonstration() {
        jeu = new JeuFictif();
        jeu.site("F1", "denomination", "Laboratoire de recherche en Informatique, Modélisation et Traitement de l’Information et de la Connaissance",
                "code", "LR99ES01", "etablissement", "Institut Supérieur d’Informatique (ISI)",
                "universite", "Université de Tunis El Manar", "chef", "Karim Ben Salah", "telephone", "+216 70 000 001",
                "email", "contact@demo.limtic.tn", "adresse", "2 rue Abou Raihane Bayrouni, 2080 Ariana");
        ResumeRapport r = new ResumeRapport();
        r.setHistorique("Le LIMTIC a été créé en 1999 à l’ISI. Il réunit des enseignants-chercheurs en informatique, "
                + "modélisation et traitement de l’information.");
        r.setThematiques("Modélisation et optimisation ; reconnaissance de la parole et imagerie ; indexation "
                + "d’information multi-source ; intelligence artificielle.");
        r.setBilan("Cette année : 1 thèse soutenue, 1 mastère soutenu et 3 doctorants inscrits.");
        jeu.ajouter("F2", r, "historique", r.getHistorique(), "thematiques", r.getThematiques(), "bilan", r.getBilan());

        chercheur("Karim Ben Salah", "Professeur d'Enseignement Supérieur", "A", "ISI El Manar");
        chercheur("Leila Trabelsi", "Maître de Conférences", "A", "ISI El Manar");
        chercheur("Mehdi Gharbi", "Maître Assistant", "B", "ISI El Manar");
        chercheur("Sonia Jlassi", "Maître de Conférences", "A", "Faculté des Sciences de Tunis");
        chercheur("Walid Hamdi", "Maître Assistant", "B", "ISI El Manar");
        chercheur("Nadia Mejri", "Technologue", "B", "Faculté des Sciences de Tunis");

        doctorant("Slim Haddad", "91000001", LocalDate.of(2023, 10, 1), null);
        doctorant("Ines Zouari", "91000002", LocalDate.of(2022, 10, 1), LocalDate.of(N, 3, 20));
        doctorant("Omar Karray", "91000003", LocalDate.of(2024, 10, 1), null);

        jeu.ajouter("F5", new CadreEquivalent(), "nom", "Hela Mansouri", "cin", "93000001", "grade", "Post-doctorant",
                "etablissement", "ISI El Manar", "recrutement", "2025-01-01");
        jeu.ajouter("F5", new CadreEquivalent(), "nom", "Fares Riahi", "cin", "93000002", "grade", "Assistant contractuel",
                "etablissement", "Faculté des Sciences de Tunis", "recrutement", "2024-09-01");

        Masterien m1 = new Masterien();
        m1.setAnneePremiereInscription(N - 2);
        jeu.ajouter("F6", m1, "nom", "Rim Ben Youssef", "cin", "92000001", "etablissement", "Faculté des Sciences de Tunis",
                "universite", "Université de Tunis El Manar", "encadrant", "Sonia Jlassi");
        Masterien m2 = new Masterien();
        m2.setAnneePremiereInscription(N - 1);
        jeu.ajouter("F6", m2, "nom", "Aymen Cherif", "cin", "92000002", "etablissement", "ISI El Manar",
                "universite", "Université de Tunis El Manar", "encadrant", "Mehdi Gharbi");

        jeu.ajouter("F13", new These(), "nom", "Ines Zouari", "sujet", "Recommandation de médicaments par réseaux de graphes",
                "directeurs", "Leila Trabelsi, Walid Hamdi", "soutenance", N + "-03-20", "etablissement", "ISI El Manar");
        jeu.ajouter("F14", new MasterSoutenu(), "nom", "Rim Ben Youssef", "sujet", "Résumé automatique de textes scientifiques",
                "encadrant", "Sonia Jlassi", "soutenance", N + "-07-08", "etablissement", "Faculté des Sciences de Tunis");
        jeu.site("F15", "intitule", "Journée scientifique LIMTIC", "type", "Journée scientifique", "date", N + "-04-10",
                "lieu", "Amphithéâtre A, ISI");
        jeu.site("F17", "intitule", "Plateforme de données de santé", "acronyme", null, "coordinateur", "Leila Trabelsi",
                "financement", "PRF", "debut", "2025-01-01", "fin", "2027-12-31");
        // une ligne encore soumise : elle ne doit pas figurer au document
        jeu.ajouter("F8", new org.projetweb.projetweb.model.rapport.Ouvrage(), StatutValidation.SOUMIS, "titre", "Ouvrage non validé");

        BudgetRapport b = new BudgetRapport();
        b.getLignes().add(new LigneBudget("Équipement", new BigDecimal("12500.250"), new BigDecimal("9800.000")));
        b.getLignes().add(new LigneBudget("Missions", new BigDecimal("3000.000"), new BigDecimal("2750.500")));
        b.getLignes().add(new LigneBudget("Documentation", new BigDecimal("1500.000"), new BigDecimal("1200.000")));
        jeu.ajouter("F18", b);
        jeu.campagne.getRubriques().add(new RubriqueCampagne("F10", null, null, true, "Aucun brevet"));

        LignesRapportService lignes = mock(LignesRapportService.class);
        when(lignes.campagne(anyInt())).thenReturn(jeu.campagne);
        when(lignes.toutes(anyInt())).thenReturn(jeu.lignes);
        RecapitulatifService recap = mock(RecapitulatifService.class);
        when(recap.calculer(anyInt(), any())).thenAnswer(i -> {
            Map<String, CalculRecapitulatif.Valeur> d = CalculRecapitulatif.calculer(N, jeu.lignes,
                    new CalculRecapitulatif.Correspondances(Set.of("Scopus"), false));
            return new RecapitulatifService.Calcul(d, CalculRecapitulatif.valeurs(d),
                    Map.of("corpsA", 3L, "corpsB", 3L, "doctorants", 4L, "theses", 0L));
        });
        ParametresService parametres = mock(ParametresService.class);
        when(parametres.identite()).thenReturn(new ParametresDtos.Identite("LIMTIC", "LIMTIC", "ISI",
                "Université de Tunis El Manar", "", "LR99ES01"));
        when(parametres.logos()).thenReturn(new ParametresDtos.Logos(null, null, null));
        constructeur = new ConstructeurDocument(lignes, recap, parametres);
    }

    void chercheur(String nom, String grade, String corps, String etab) {
        jeu.ajouter("F3", new Chercheur(), "nom", nom, "grade", grade, "corps", corps, "etablissement", etab,
                "universite", "Université de Tunis El Manar");
    }

    void doctorant(String nom, String cin, LocalDate inscription, LocalDate soutenance) {
        Doctorant d = new Doctorant();
        d.setDateInscription(inscription);
        d.setDateSoutenance(soutenance);
        d.setStatut(soutenance == null ? StatutDoctorant.EN_COURS : StatutDoctorant.SOUTENU);
        jeu.ajouter("F4", d, "nom", nom, "cin", cin, "etablissement", "ISI El Manar", "universite", "Université de Tunis El Manar");
    }

    @Test
    void rapport_word_provisoire_sans_cin() throws Exception {
        DonneesDocument d = constructeur.construire(N, false, false, null);
        byte[] docx = new GenerateurWord().generer(d);
        Files.createDirectories(SORTIE);
        Files.write(SORTIE.resolve("LIMTIC_Rapport_activite_" + N + "_v1_provisoire.docx"), docx);

        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(docx))) {
            String texte = doc.getParagraphs().stream().map(p -> p.getText()).reduce("", (a, b) -> a + "\n" + b);
            assertThat(texte).contains("RAPPORT D’ACTIVITÉ " + N, "Code de la structure : LR99ES01", "Version provisoire",
                    "Enseignants-chercheurs", "Brevets", "Néant", "Tableau récapitulatif");
            assertThat(texte).doesNotContain("Ouvrage non validé");
            // filigrane dans l'en-tête de page
            assertThat(doc.getHeaderList()).isNotEmpty();
            assertThat(doc.getHeaderList().get(0)._getHdrFtr().xmlText()).contains("PROVISOIRE");
            // titres numérotés automatiquement (liste Word)
            assertThat(doc.getParagraphs().stream().filter(p -> p.getNumID() != null).count()).isEqualTo(18);
            XWPFTable doctorants = doc.getTables().stream()
                    .filter(t -> t.getRow(0).getCell(1).getText().equals("Nom et prénom")
                            && t.getRow(0).getTableCells().size() == 5).findFirst().orElseThrow();
            assertThat(doctorants.getRow(0).isRepeatHeader()).isTrue();
            assertThat(doctorants.getRow(1).getCell(2).getText()).isEqualTo("•••• 0001"); // CIN masqué
        }
    }

    @Test
    void rapport_word_final_avec_cin_sans_filigrane() throws Exception {
        byte[] docx = new GenerateurWord().generer(constructeur.construire(N, true, true, null));
        Files.createDirectories(SORTIE);
        Files.write(SORTIE.resolve("LIMTIC_Rapport_activite_" + N + "_v2_final_avec_CIN.docx"), docx);
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(docx))) {
            assertThat(doc.getHeaderList().stream().noneMatch(h -> h._getHdrFtr().xmlText().contains("PROVISOIRE"))).isTrue();
            String tout = doc.getTables().stream().map(XWPFTable::getText).reduce("", String::concat);
            assertThat(tout).contains("91000001");
        }
    }

    @Test
    void excel_un_onglet_par_tableau_et_pdf() throws Exception {
        DonneesDocument d = constructeur.construire(N, false, false, null);
        byte[] xlsx = new GenerateurExcel().generer(d);
        Files.createDirectories(SORTIE);
        Files.write(SORTIE.resolve("LIMTIC_Rapport_activite_" + N + "_v1_provisoire.xlsx"), xlsx);
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            assertThat(wb.getNumberOfSheets()).isEqualTo(19); // identité + F2..F18 + récapitulatif
            assertThat(wb.getSheet("F4 Doctorants").getRow(3).getCell(1).getStringCellValue()).isEqualTo("Nom et prénom");
            assertThat(wb.getSheet("F10 Brevets").getRow(3).getCell(0).getStringCellValue()).isEqualTo("Néant");
        }
        byte[] pdf = new GenerateurPdfOpenPdf().generer(d);
        Files.write(SORTIE.resolve("LIMTIC_Rapport_activite_" + N + "_v1_provisoire.pdf"), pdf);
        assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
    }
}
