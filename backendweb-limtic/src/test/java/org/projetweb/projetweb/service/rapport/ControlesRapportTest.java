package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.*;
import org.projetweb.projetweb.service.rapport.controles.*;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Element;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport.Resultat;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;

/** Chaque contrôle bloquant, les avertissements, l'exécution (ordre, sans objet, ignorés) et l'extraction Ollama. */
class ControlesRapportTest {

    static final int N = JeuFictif.ANNEE;
    JeuFictif jeu;

    @BeforeEach
    void jeu() {
        jeu = new JeuFictif();
    }

    List<Element> evaluer(ControleRapport c, String section) {
        return c.evaluer(section, jeu.contexte(null, null));
    }

    // ── Bloquants ────────────────────────────────────────────────────

    @Test
    void page_de_garde_incomplete() {
        jeu.site("F1", "denomination", "LIMTIC", "code", null, "etablissement", "ISI", "universite", null, "chef", "L. Haddad");
        List<Element> e = evaluer(new ControlesStandard.PageDeGarde(), "F1");
        assertThat(e).extracting(Element::libelle).containsExactly("Code de la structure manquant", "Université manquante");
        assertThat(new ControlesStandard.PageDeGarde().message(2, "F1")).isEqualTo("2 informations manquent sur la page de garde");
    }

    @Test
    void champ_obligatoire_lignes_formulaires_et_neant() {
        ControleRapport c = new ControlesStandard.ChampObligatoire();
        jeu.ajouter("F8", new Ouvrage(), "titre", "Complet", "auteurs", "K", "editeur", "CPU", "annee", "2026", "isbn", "9789973000000");
        jeu.ajouter("F8", new Ouvrage(), "titre", "Sans éditeur", "auteurs", "K", "editeur", null, "annee", "2026", "isbn", null);
        assertThat(evaluer(c, "F8")).singleElement().satisfies(x -> assertThat(x.detail()).isEqualTo("Éditeur manquant · ISBN manquant"));
        assertThat(c.message(1, "F8")).isEqualTo("1 ligne a un champ obligatoire vide");

        // CIN et directeur de thèse : contrôles dédiés, pas ici
        jeu.ajouter("F4", new Doctorant(), "nom", "A", "cin", null, "etablissement", "ISI", "universite", "UTM");
        assertThat(evaluer(c, "F4")).isEmpty();

        // F16 : la convention signée compte aussi comme pièce jointe
        jeu.site("F16", "reference", "R", "type", "T", "partenaire", "P", "pays", "TN", "objet", "O", "debut", "2026-01-01", "fichier", null);
        assertThat(evaluer(c, "F16")).singleElement().satisfies(x -> assertThat(x.detail()).isEqualTo("Convention signée manquante"));

        // F2 : formulaire absent → sans objet ; présent → textes vides signalés
        assertThat(evaluer(c, "F2")).isNull();
        ResumeRapport r = new ResumeRapport();
        r.setHistorique("Créé en 1999");
        jeu.ajouter("F2", r);
        assertThat(evaluer(c, "F2")).extracting(Element::libelle).containsExactly("Thématiques à rédiger", "Bilan à rédiger");
        assertThat(c.message(2, "F2")).isEqualTo("2 champs obligatoires sont vides");

        // F18 : aucune rubrique, puis crédits alloués manquants
        BudgetRapport b = jeu.ajouter("F18", new BudgetRapport());
        assertThat(evaluer(c, "F18")).extracting(Element::libelle).containsExactly("Aucune rubrique budgétaire saisie");
        b.getLignes().add(new LigneBudget("Missions", null, BigDecimal.ONE));
        assertThat(evaluer(c, "F18")).singleElement().satisfies(x -> assertThat(x.detail()).isEqualTo("Crédits alloués manquants"));

        jeu.campagne.getRubriques().add(new RubriqueCampagne("F8", null, null, true, null));
        assertThat(evaluer(c, "F8")).isEmpty();
    }

    @Test
    void cin_invalide_manquant_ou_en_double() {
        jeu.ajouter("F4", new Doctorant(), "nom", "Valide", "cin", "04107919");
        jeu.ajouter("F4", new Doctorant(), "nom", "Manquant", "cin", null);
        jeu.ajouter("F4", new Doctorant(), "nom", "Court", "cin", "1234567");
        jeu.ajouter("F4", new Doctorant(), "nom", "Double 1", "cin", "11112222");
        jeu.ajouter("F4", new Doctorant(), "nom", "Double 2", "cin", "11112222");
        assertThat(evaluer(new ControlesStandard.Cin(), "F4")).extracting(Element::detail).containsExactly(
                "CIN manquant", "CIN invalide : 8 chiffres attendus",
                "CIN en double (se termine par 2222)", "CIN en double (se termine par 2222)");
    }

    @Test
    void publication_sans_auteur_du_laboratoire() {
        ControleRapport c = new ControlesStandard.PublicationAuteur();
        jeu.site("F7", "titre", "Sans équipe", "auteurs", "John Doe");
        assertThat(evaluer(c, "F7")).isNull(); // aucun membre connu : sans objet

        jeu.ajouter("F3", new Chercheur(), "nom", "Leïla Haddad");
        jeu.site("F7", "titre", "Avec membre", "auteurs", "J. Smith, Leila HADDAD");
        jeu.site("F7", "titre", "Sans auteur", "auteurs", null);
        assertThat(evaluer(c, "F7")).extracting(Element::detail)
                .containsExactly("Auteurs : John Doe", "Aucun auteur renseigné");
    }

    @Test
    void these_soutenue_sans_encadrant() {
        jeu.ajouter("F13", new These(), "nom", "A", "directeurs", "K. Ben Salah");
        jeu.ajouter("F13", new These(), "nom", "B", "directeurs", null);
        assertThat(evaluer(new ControlesStandard.TheseEncadrant(), "F13")).extracting(Element::libelle).containsExactly("F13 : B");
    }

    @Test
    void resume_trop_long() {
        ResumeRapport r = new ResumeRapport();
        r.setHistorique("h");
        r.setThematiques("t".repeat(501));
        r.setBilan("b".repeat(500));
        jeu.ajouter("F2", r);
        assertThat(evaluer(new ControlesStandard.ResumeLongueur(), "F2")).singleElement().satisfies(x -> {
            assertThat(x.libelle()).isEqualTo("Thématiques de recherche");
            assertThat(x.detail()).isEqualTo("501 caractères sur 500");
        });
    }

    @Test
    void rubrique_vide_sauf_neant() {
        ControleRapport c = new ControlesStandard.RubriqueVide();
        assertThat(evaluer(c, "F10")).singleElement().satisfies(x -> assertThat(x.libelle()).isEqualTo("F10 Brevets"));
        jeu.campagne.getRubriques().add(new RubriqueCampagne("F10", null, null, true, "Aucun brevet"));
        assertThat(evaluer(c, "F10")).isEmpty();
        assertThat(c.sections()).doesNotContain("F1", "F2", "F18");
    }

    @Test
    void lignes_encore_soumises() {
        jeu.ajouter("F8", new Ouvrage(), StatutValidation.SOUMIS, "titre", "A");
        jeu.ajouter("F8", new Ouvrage(), "titre", "B");
        assertThat(evaluer(new ControlesStandard.LignesSoumises(), "F8")).singleElement()
                .satisfies(x -> assertThat(x.detail()).isEqualTo("Saisi par auteur@limtic.tn"));
    }

    // ── Avertissements ───────────────────────────────────────────────

    @Test
    void doublon_par_doi_ou_titre_normalise() {
        jeu.site("F7", "titre", "Deep Learning: A Survey", "doi", "https://doi.org/10.1/abc");
        jeu.site("F7", "titre", "Autre", "doi", "10.1/ABC");
        jeu.site("F7", "titre", "deep learning — a survey!", "doi", null);
        jeu.site("F7", "titre", "Unique", "doi", null);
        assertThat(evaluer(new ControlesStandard.Doublon(), "F7")).extracting(Element::detail).containsExactly(
                "Même DOI qu’une autre ligne", "Même DOI qu’une autre ligne", "Même titre qu’une autre ligne");
    }

    @Test
    void budget_depasse() {
        BudgetRapport b = jeu.ajouter("F18", new BudgetRapport());
        b.getLignes().add(new LigneBudget("Équipement", new BigDecimal("12500.250"), new BigDecimal("9800")));
        b.getLignes().add(new LigneBudget("Missions", new BigDecimal("3000"), new BigDecimal("3500.5")));
        assertThat(evaluer(new ControlesStandard.BudgetDepasse(), "F18")).singleElement()
                .satisfies(x -> assertThat(x.detail()).isEqualTo("Engagés 3 500,5 TND pour 3 000 TND alloués"));
    }

    @Test
    void doctorat_de_plus_de_six_ans_et_soutenance_avant_inscription() {
        Doctorant d = new Doctorant();
        d.setDateInscription(LocalDate.of(2018, 10, 1));
        jeu.ajouter("F4", d, "nom", "Ancien");
        Doctorant r = new Doctorant();
        r.setDateInscription(LocalDate.of(2021, 10, 1));
        jeu.ajouter("F4", r, "nom", "Récent");
        assertThat(evaluer(new ControlesStandard.DoctoratDuree(), "F4")).singleElement()
                .satisfies(x -> assertThat(x.detail()).isEqualTo("Inscrit le 1 oct. 2018 : 8 ans au 31/12/2026"));

        These t = new These();
        t.setDoctorant(r);
        t.setDateSoutenance(LocalDate.of(2020, 6, 1));
        jeu.ajouter("F13", t, "nom", "Incohérente");
        assertThat(evaluer(new ControlesStandard.DatesThese(), "F13")).singleElement()
                .satisfies(x -> assertThat(x.detail()).isEqualTo("Soutenance le 1 juin 2020, inscription le 1 oct. 2021"));
    }

    @Test
    void variation_forte_avec_n_moins_1() {
        ControleRapport c = new ControlesStandard.Variation();
        Map<String, Long> cur = Map.of("theses", 6L, "masteres", 4L);
        assertThat(c.evaluer("F13", jeu.contexte(cur, null))).isNull(); // pas de N-1 : sans objet
        Map<String, Long> prev = Map.of("theses", 3L, "masteres", 3L);
        assertThat(c.evaluer("F13", jeu.contexte(cur, prev))).singleElement()
                .satisfies(x -> assertThat(x.detail()).isEqualTo("6 en 2026, 3 en 2025 (+100 %)"));
        assertThat(c.evaluer("F14", jeu.contexte(cur, prev))).isEmpty(); // +1 : sous le seuil de 3 unités
    }

    @Test
    void bilan_chiffres_via_ollama_et_ignore_si_ollama_ne_repond_pas() {
        ResumeRapport r = new ResumeRapport();
        r.setBilan("Cette année : 12 publications et 3 thèses soutenues.");
        jeu.ajouter("F2", r);
        Map<String, Long> valeurs = Map.of("publications", 10L, "theses", 3L);

        ExtracteurChiffresBilan ok = new ExtracteurChiffresBilan(p -> """
                Voici : [{"nombre": 12, "indicateur": "publications", "citation": "12 publications"},
                         {"nombre": 3, "indicateur": "theses", "citation": "3 thèses soutenues"},
                         {"nombre": 2026, "indicateur": "annee"}]""", true, 10, Clock.systemUTC());
        assertThat(new ControleBilanChiffres(ok).evaluer("F2", jeu.contexte(valeurs, null))).singleElement().satisfies(x -> {
            assertThat(x.libelle()).isEqualTo("« 12 publications » dans le bilan");
            assertThat(x.detail()).isEqualTo("Récapitulatif II-1 Publications impactées : 10");
        });

        ExtracteurChiffresBilan lent = new ExtracteurChiffresBilan(p -> {
            try { Thread.sleep(3000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            return "[]";
        }, true, 1, Clock.systemUTC());
        long t0 = System.currentTimeMillis();
        assertThat(new ControleBilanChiffres(lent).evaluer("F2", jeu.contexte(valeurs, null))).isNull();
        assertThat(System.currentTimeMillis() - t0).isLessThan(2500);

        ExtracteurChiffresBilan absent = new ExtracteurChiffresBilan(p -> { throw new IllegalStateException("connexion refusée"); },
                true, 10, Clock.systemUTC());
        assertThat(new ControleBilanChiffres(absent).evaluer("F2", jeu.contexte(valeurs, null))).isNull();
    }

    @Test
    void bilan_sans_chiffre_l_exemple_du_prompt_recopie_est_ecarte() {
        ExtracteurChiffresBilan recopie = new ExtracteurChiffresBilan(p -> """
                [{"nombre": 12, "indicateur": "publications", "citation": "12 publications"}]""", true, 10, Clock.systemUTC());
        assertThat(recopie.extraire("Année riche : publications et une thèse soutenue.")).hasValue(List.of());
        assertThat(recopie.extraire("Nous comptons 12 publications.")).get().asList().hasSize(1);
        assertThat(recopie.extraire("Nous comptons 112 publications.")).hasValue(List.of());
    }

    @Test
    void extraction_en_cache_par_texte() {
        AtomicInteger appels = new AtomicInteger();
        Function<String, String> modele = p -> { appels.incrementAndGet(); return "[]"; };
        ExtracteurChiffresBilan e = new ExtracteurChiffresBilan(modele, true, 10, Clock.systemUTC());
        e.extraire("12 publications");
        e.extraire("12 publications");
        assertThat(appels).hasValue(1);
        e.oublier();
        e.extraire("12 publications");
        assertThat(appels).hasValue(2);
        assertThat(new ExtracteurChiffresBilan(modele, false, 10, Clock.systemUTC()).extraire("3 thèses")).isEmpty();
    }

    // ── Exécution ────────────────────────────────────────────────────

    ControlesRapportService service() {
        List<ControleRapport> l = new ArrayList<>(List.of(new ControlesStandard.Variation(), new ControlesStandard.Doublon(),
                new ControlesStandard.LignesSoumises(), new ControlesStandard.RubriqueVide(), new ControlesStandard.PageDeGarde()));
        return new ControlesRapportService(l);
    }

    @Test
    void ordre_de_la_configuration_sans_objet_omis_et_bloquants_comptes() {
        jeu.site("F1", "denomination", "LIMTIC", "code", "LR99", "etablissement", "ISI", "universite", "UTM", "chef", "L. H.");
        List<Resultat> r = service().executer(jeu.contexte(null, null), false);
        assertThat(r).extracting(Resultat::code).first().isEqualTo("PAGE_DE_GARDE");
        assertThat(r).extracting(Resultat::code).doesNotContain("VARIATION"); // pas de N-1
        assertThat(r.stream().filter(x -> x.id().equals("PAGE_DE_GARDE:F1")).findFirst().orElseThrow().etat()).isEqualTo("REUSSI");
        // 15 rubriques vides non « Néant »
        assertThat(service().bloquants(jeu.contexte(null, null))).isEqualTo(15);
    }

    @Test
    void avertissement_ignore_non_compte() {
        jeu.site("F7", "titre", "Même", "doi", null);
        jeu.site("F7", "titre", "même", "doi", null);
        jeu.campagne.getControlesIgnores().add(new ControleIgnore("DOUBLON:F7", "Deux éditions distinctes", "L. H.", LocalDateTime.now()));
        var d = service().detail(jeu.contexte(null, null));
        var doublon = d.resultats().stream().filter(x -> x.id().equals("DOUBLON:F7")).findFirst().orElseThrow();
        assertThat(doublon.etat()).isEqualTo("IGNORE");
        assertThat(doublon.ignore().motif()).isEqualTo("Deux éditions distinctes");
        assertThat(d.avertissements()).isZero();
        assertThat(d.ignores()).isEqualTo(1);
    }

    @Test
    void un_controle_bloquant_ne_s_ignore_pas_meme_enregistre() {
        jeu.campagne.getControlesIgnores().add(new ControleIgnore("RUBRIQUE_VIDE:F10", "motif suffisant", "x", LocalDateTime.now()));
        var r = service().executer(jeu.contexte(null, null), true).stream()
                .filter(x -> x.id().equals("RUBRIQUE_VIDE:F10")).findFirst().orElseThrow();
        assertThat(r.etat()).isEqualTo("ECHEC");
    }
}
