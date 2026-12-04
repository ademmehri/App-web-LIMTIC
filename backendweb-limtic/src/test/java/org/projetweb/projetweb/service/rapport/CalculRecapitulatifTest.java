package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.Brevet;
import org.projetweb.projetweb.model.rapport.ObtentionVegetale;
import org.projetweb.projetweb.model.rapport.Ouvrage;
import org.projetweb.projetweb.service.rapport.recapitulatif.CalculRecapitulatif;
import org.projetweb.projetweb.service.rapport.recapitulatif.CalculRecapitulatif.Correspondances;
import org.projetweb.projetweb.service.rapport.recapitulatif.CalculRecapitulatif.Valeur;
import org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif;

import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Chaque règle du récapitulatif (I-1 à III-3) sur un jeu fictif : un élément qui compte, un qui ne compte pas
 * (hors règle) et un non validé (jamais compté).
 */
class CalculRecapitulatifTest {

    static final int N = JeuFictif.ANNEE;
    static final StatutValidation SOUMIS = StatutValidation.SOUMIS;
    final Correspondances corr = new Correspondances(Set.of("Scopus", "Web of Science"), false);
    JeuFictif jeu;

    @BeforeEach
    void jeu() {
        jeu = new JeuFictif();
    }

    Map<String, Valeur> calcul() {
        return CalculRecapitulatif.calculer(N, jeu.lignes, corr);
    }

    long valeur(String cle) {
        return calcul().get(cle).valeur();
    }

    @Test
    void lignes_identiques_au_front() {
        assertThat(LignesRecapitulatif.TOUTES).extracting(LignesRecapitulatif.Ligne::code).containsExactly(
                "I-1", "I-2", "I-3", "I-4", "I-5", "II-1", "II-2", "II-3", "II-4", "II-5", "II-6", "II-7", "II-8",
                "III-1", "III-2", "III-3");
        assertThat(calcul()).containsOnlyKeys(LignesRecapitulatif.TOUTES.stream().map(LignesRecapitulatif.Ligne::cle).toList());
    }

    @Test
    void i1_i2_corps_a_et_b_selon_la_table_grade_corps() {
        jeu.ajouter("F3", new Chercheur(), "nom", "Karim Ben Salah", "corps", "A");
        jeu.ajouter("F3", new Chercheur(), "nom", "Leïla Haddad", "corps", "A");
        jeu.ajouter("F3", new Chercheur(), "nom", "Sami Trabelsi", "corps", "B");
        jeu.ajouter("F3", new Chercheur(), "nom", "Grade inconnu", "corps", null);
        jeu.ajouter("F3", new Chercheur(), SOUMIS, "nom", "Non validé", "corps", "A");
        assertThat(valeur("corpsA")).isEqualTo(2);
        assertThat(valeur("corpsB")).isEqualTo(1);
        assertThat(calcul().get("corpsA").elements()).extracting(CalculRecapitulatif.Element::libelle)
                .containsExactly("F3 : Karim Ben Salah", "F3 : Leïla Haddad");
    }

    @Test
    void i3_doctorants_inscrits_au_31_12_et_non_soutenus_avant_l_annee() {
        jeu.ajouter("F4", doctorant(LocalDate.of(2023, 10, 1), null), "nom", "En cours");
        jeu.ajouter("F4", doctorant(LocalDate.of(2022, 10, 1), LocalDate.of(N, 6, 30)), "nom", "Soutenu dans l'année");
        jeu.ajouter("F4", doctorant(LocalDate.of(N + 1, 1, 5), null), "nom", "Inscrit après le 31/12");
        jeu.ajouter("F4", doctorant(LocalDate.of(2020, 10, 1), LocalDate.of(N - 1, 12, 15)), "nom", "Soutenu avant");
        Doctorant sansDate = doctorant(null, null);
        sansDate.setAnneePremiereInscription(N);
        jeu.ajouter("F4", sansDate, "nom", "Année de première inscription seulement");
        jeu.ajouter("F4", doctorant(LocalDate.of(2023, 10, 1), null), SOUMIS, "nom", "Non validé");
        assertThat(valeur("doctorants")).isEqualTo(3);
    }

    @Test
    void i4_masteriens_inscrits_et_non_diplomes_avant_l_annee() {
        jeu.ajouter("F6", masterien(N - 1, StatutMasterien.EN_COURS, null), "nom", "En cours");
        jeu.ajouter("F6", masterien(N - 1, StatutMasterien.DIPLOME, LocalDate.of(N, 7, 1)), "nom", "Diplômé dans l'année");
        jeu.ajouter("F6", masterien(N - 2, StatutMasterien.DIPLOME, LocalDate.of(N - 1, 7, 1)), "nom", "Diplômé avant");
        jeu.ajouter("F6", masterien(N + 1, StatutMasterien.EN_COURS, null), "nom", "Inscrit l'année suivante");
        jeu.ajouter("F6", masterien(null, StatutMasterien.EN_COURS, null), "nom", "Sans inscription");
        assertThat(valeur("masteriens")).isEqualTo(2);
    }

    @Test
    void i5_cadres_recrutes_au_plus_tard_le_31_12() {
        jeu.ajouter("F5", new CadreEquivalent(), "nom", "Recruté", "recrutement", "2019-09-01");
        jeu.ajouter("F5", new CadreEquivalent(), "nom", "Le 31/12", "recrutement", N + "-12-31");
        jeu.ajouter("F5", new CadreEquivalent(), "nom", "Recruté après", "recrutement", (N + 1) + "-01-02");
        jeu.ajouter("F5", new CadreEquivalent(), "nom", "Sans date", "recrutement", null);
        assertThat(valeur("cadres")).isEqualTo(2);
    }

    @Test
    void ii1_publications_impactees_selon_la_table_d_indexation() {
        jeu.site("F7", "titre", "A", "annee", String.valueOf(N), "indexation", "Scopus Q1");
        jeu.site("F7", "titre", "B", "annee", String.valueOf(N), "indexation", "Web of Science");
        jeu.site("F7", "titre", "C", "annee", String.valueOf(N), "indexation", "Google Scholar");
        jeu.site("F7", "titre", "D", "annee", String.valueOf(N - 1), "indexation", "Scopus");
        jeu.site("F7", SOUMIS, "titre", "E", "annee", String.valueOf(N), "indexation", "Scopus");
        assertThat(valeur("publications")).isEqualTo(2);
    }

    @Test
    void ii1_indisponible_sans_aucune_indexation_et_zero_sans_publication() {
        assertThat(valeur("publications")).isZero();
        jeu.site("F7", "titre", "A", "annee", String.valueOf(N), "indexation", null);
        assertThat(calcul().get("publications").valeur()).isNull();
    }

    @Test
    void ii2_ouvrages_de_l_annee_d_edition() {
        jeu.ajouter("F8", new Ouvrage(), "titre", "A", "annee", String.valueOf(N));
        jeu.ajouter("F8", new Ouvrage(), "titre", "B", "annee", String.valueOf(N - 1));
        jeu.ajouter("F8", new Ouvrage(), SOUMIS, "titre", "C", "annee", String.valueOf(N));
        assertThat(valeur("ouvrages")).isEqualTo(1);
    }

    @Test
    void ii3_chapitres_indisponibles_tant_que_les_publications_n_ont_pas_de_type() {
        assertThat(calcul().get("chapitres").valeur()).isNull();
        jeu.site("F9", "titre", "Chapitre", "annee", String.valueOf(N));
        Map<String, Valeur> avecType = CalculRecapitulatif.calculer(N, jeu.lignes, new Correspondances(Set.of(), true));
        assertThat(avecType.get("chapitres").valeur()).isEqualTo(1);
    }

    @Test
    void ii4_ii5_brevets_et_obtentions_dates_dans_l_annee() {
        jeu.ajouter("F10", new Brevet(), "titre", "A", "date", N + "-03-01");
        jeu.ajouter("F10", new Brevet(), "titre", "B", "date", (N - 1) + "-03-01");
        jeu.ajouter("F11", new ObtentionVegetale(), "denomination", "Blé", "date", N + "-05-01");
        jeu.ajouter("F11", new ObtentionVegetale(), SOUMIS, "denomination", "Orge", "date", N + "-05-01");
        assertThat(valeur("brevets")).isEqualTo(1);
        assertThat(valeur("obtentions")).isEqualTo(1);
    }

    @Test
    void ii6_habilitations_obtenues_dans_l_annee() {
        jeu.ajouter("F12", new Habilitation(), "chercheur", "A", "date", String.valueOf(N));
        jeu.ajouter("F12", new Habilitation(), "chercheur", "B", "date", String.valueOf(N - 1));
        assertThat(valeur("habilitations")).isEqualTo(1);
    }

    @Test
    void ii7_ii8_theses_et_masteres_soutenus_dans_l_annee() {
        jeu.ajouter("F13", new These(), "nom", "A", "soutenance", N + "-06-30");
        jeu.ajouter("F13", new These(), "nom", "B", "soutenance", String.valueOf(N));
        jeu.ajouter("F13", new These(), "nom", "C", "soutenance", (N - 1) + "-06-30");
        jeu.ajouter("F14", new MasterSoutenu(), "nom", "D", "soutenance", N + "-07-01");
        jeu.ajouter("F14", new MasterSoutenu(), SOUMIS, "nom", "E", "soutenance", N + "-07-01");
        assertThat(valeur("theses")).isEqualTo(2);
        assertThat(valeur("masteres")).isEqualTo(1);
    }

    @Test
    void iii1_seminaires_debutant_dans_l_annee() {
        jeu.site("F15", "intitule", "Journée IA", "date", N + "-04-10");
        jeu.site("F15", "intitule", "Atelier", "date", (N - 1) + "-12-10");
        assertThat(valeur("seminaires")).isEqualTo(1);
    }

    @Test
    void iii2_conventions_signees_au_31_12_et_en_vigueur() {
        jeu.site("F16", "reference", "C1", "debut", "2024-01-01", "fin", null);
        jeu.site("F16", "reference", "C2", "debut", "2023-01-01", "fin", N + "-03-01");
        jeu.site("F16", "reference", "C3", "debut", "2020-01-01", "fin", (N - 1) + "-12-31");
        jeu.site("F16", "reference", "C4", "debut", (N + 1) + "-01-01", "fin", null);
        jeu.site("F16", "reference", "C5", "debut", null, "annee", String.valueOf(N - 2), "fin", null);
        assertThat(valeur("conventions")).isEqualTo(3);
    }

    @Test
    void iii3_projets_en_cours_pendant_l_annee() {
        jeu.site("F17", "intitule", "P1", "debut", "2024-01-01", "fin", null);
        jeu.site("F17", "intitule", "P2", "debut", "2024-01-01", "fin", N + "-01-01");
        jeu.site("F17", "intitule", "P3", "debut", "2020-01-01", "fin", (N - 1) + "-12-31");
        jeu.site("F17", "intitule", "P4", "debut", null, "fin", null);
        assertThat(valeur("projets")).isEqualTo(2);
    }

    @Test
    void rubrique_vide_compte_zero_et_rejet_jamais_compte() {
        assertThat(valeur("brevets")).isZero();
        Brevet rejete = jeu.ajouter("F10", new Brevet(), StatutValidation.BROUILLON, "titre", "R", "date", N + "-02-01");
        rejete.setMotifRejet("Numéro manquant");
        jeu.ajouter("F10", new Brevet(), StatutValidation.VERROUILLE, "titre", "V", "date", N + "-02-01");
        assertThat(valeur("brevets")).isEqualTo(1);
    }

    static Doctorant doctorant(LocalDate inscription, LocalDate soutenance) {
        Doctorant d = new Doctorant();
        d.setDateInscription(inscription);
        d.setDateSoutenance(soutenance);
        d.setStatut(soutenance == null ? StatutDoctorant.EN_COURS : StatutDoctorant.SOUTENU);
        return d;
    }

    static Masterien masterien(Integer inscription, StatutMasterien statut, LocalDate soutenance) {
        Masterien m = new Masterien();
        m.setAnneePremiereInscription(inscription);
        m.setStatut(statut);
        m.setDateSoutenance(soutenance);
        return m;
    }
}
