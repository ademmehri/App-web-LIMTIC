package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Condition;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Passage;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Responsable;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Progression;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.RubriqueCampagne;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Conditions de passage (identiques à campaign-rules.ts) et décisions : autorisé, refusé, forcé, réouverture. */
class RegleCampagneTest {

    static final Compte ADMIN = Compte.builder().id(2L).nom("Admin").prenom("A").email("admin@limtic.tn").role(Role.ROLE_ADMIN).build();
    static final Compte DIRECTEUR = Compte.builder().id(3L).nom("Haddad").prenom("Leïla").email("dir@limtic.tn").role(Role.ROLE_DIRECTEUR).build();
    static final LocalDate AUJOURDHUI = LocalDate.of(2026, 11, 27);

    static CampagneRapport campagne(EtapeCampagne etape, boolean prete) {
        CampagneRapport c = new CampagneRapport();
        c.setAnnee(2026);
        c.setEtape(etape);
        c.setArreteBudget(LocalDate.of(2026, 10, 31));
        if (prete) {
            c.setOuverture(LocalDate.of(2026, 10, 5));
            c.setFinSaisie(LocalDate.of(2026, 12, 3));
            c.setFinRevue(LocalDate.of(2026, 12, 18));
            c.setCloturePrevue(LocalDate.of(2027, 1, 15));
        }
        for (String code : Rubriques.ORDRE) {
            c.getRubriques().add(new RubriqueCampagne(code, prete ? "Hichem Trabelsi" : null, null, false, null));
        }
        return c;
    }

    /** 18 rubriques avec une ligne chacune, dans l'état donné. */
    static List<Progression> sections(String etat) {
        List<Progression> l = new ArrayList<>();
        for (String code : Rubriques.ORDRE) {
            l.add(new Progression(code, 1, etat.equals("VALIDE") ? 1 : 0, etat.equals("SOUMIS") ? 1 : 0,
                    etat.equals("BROUILLON") ? 1 : 0, etat.equals("REJETE") ? 1 : 0, false,
                    new Responsable("Hichem Trabelsi", null), 0, null));
        }
        return l;
    }

    static List<Passage> passages(CampagneRapport c, List<Progression> s, Long bloquants) {
        return RegleCampagne.passages(c, s, bloquants, AUJOURDHUI);
    }

    static Passage passage(List<Passage> l, EtapeCampagne de) {
        return l.stream().filter(p -> p.from() == de).findFirst().orElseThrow();
    }

    static Condition condition(Passage p, String key) {
        return p.conditions().stream().filter(c -> c.key().equals(key)).findFirst().orElseThrow();
    }

    // ── Conditions ───────────────────────────────────────────────────

    @Test
    void preparation_conditions_et_libelles_du_front() {
        CampagneRapport c = campagne(EtapeCampagne.PREPARATION, false);
        Passage p = passage(passages(c, List.of(), 0L), EtapeCampagne.PREPARATION);

        assertThat(p.mode()).isEqualTo("toutes");
        assertThat(p.pret()).isFalse();
        assertThat(condition(p, "dates").detail())
                .isEqualTo("À renseigner : ouverture, fin de la saisie, fin de la revue, clôture prévue");
        assertThat(condition(p, "responsables").detail()).isEqualTo("18 rubriques sans responsable : F1, F2, F3, F4…");
        assertThat(condition(p, "f1").detail()).isEqualTo("Fiche d’identité non saisie");
    }

    @Test
    void saisie_vers_revue_une_condition_suffit() {
        CampagneRapport c = campagne(EtapeCampagne.SAISIE, true);
        Passage p = passage(passages(c, sections("BROUILLON"), 0L), EtapeCampagne.SAISIE);
        assertThat(p.mode()).isEqualTo("une");
        assertThat(p.pret()).isFalse();
        assertThat(condition(p, "echeance").detail()).isEqualTo("Fin de la saisie : 3 déc. 2026");

        c.setFinSaisie(LocalDate.of(2026, 11, 27)); // échéance atteinte aujourd'hui
        assertThat(passage(passages(c, sections("BROUILLON"), 0L), EtapeCampagne.SAISIE).pret()).isTrue();
        // ou toutes les rubriques soumises
        c.setFinSaisie(LocalDate.of(2026, 12, 3));
        assertThat(passage(passages(c, sections("SOUMIS"), 0L), EtapeCampagne.SAISIE).pret()).isTrue();
    }

    @Test
    void cloture_controles_imperatifs() {
        CampagneRapport c = campagne(EtapeCampagne.REVUE, true);
        Passage avecBloquant = passage(passages(c, sections("VALIDE"), 2L), EtapeCampagne.REVUE);
        assertThat(avecBloquant.pret()).isFalse();
        assertThat(avecBloquant.forcable()).isFalse();
        assertThat(condition(avecBloquant, "controles").detail()).isEqualTo("2 contrôles bloquants à corriger");

        Passage nonVerifie = passage(passages(c, sections("VALIDE"), null), EtapeCampagne.REVUE);
        assertThat(condition(nonVerifie, "controles").detail()).isEqualTo("Contrôles non vérifiés");

        assertThat(passage(passages(c, sections("VALIDE"), 0L), EtapeCampagne.REVUE).pret()).isTrue();
    }

    // ── Passages autorisés ───────────────────────────────────────────

    @Test
    void passage_autorise_quand_les_conditions_sont_remplies() {
        CampagneRapport c = campagne(EtapeCampagne.PREPARATION, true);
        List<Progression> s = sections("VALIDE");
        RegleCampagne.Decision d = RegleCampagne.verifier(c, EtapeCampagne.SAISIE, false, null, ADMIN, passages(c, s, 0L));
        assertThat(d.vers()).isEqualTo(EtapeCampagne.SAISIE);
        assertThat(d.force()).isFalse();
    }

    @Test
    void cloture_autorisee_sans_bloquant_ni_soumis() {
        CampagneRapport c = campagne(EtapeCampagne.REVUE, true);
        RegleCampagne.Decision d = RegleCampagne.verifier(c, EtapeCampagne.CLOTUREE, false, null, ADMIN,
                passages(c, sections("VALIDE"), 0L));
        assertThat(d.vers()).isEqualTo(EtapeCampagne.CLOTUREE);
    }

    // ── Passages refusés ─────────────────────────────────────────────

    @Test
    void passage_refuse_si_conditions_non_remplies() {
        CampagneRapport c = campagne(EtapeCampagne.PREPARATION, false);
        List<Passage> p = passages(c, List.of(), 0L);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.SAISIE, false, null, DIRECTEUR, p))
                .isInstanceOf(RegleRapportException.class)
                .hasFieldOrPropertyWithValue("code", "CONDITIONS_NON_REMPLIES")
                .hasMessageContaining("Dates de la campagne fixées");
    }

    @Test
    void saut_d_etape_refuse() {
        CampagneRapport c = campagne(EtapeCampagne.PREPARATION, true);
        List<Passage> p = passages(c, sections("VALIDE"), 0L);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.REVUE, true, "urgent", DIRECTEUR, p))
                .isInstanceOf(RegleRapportException.class)
                .hasFieldOrPropertyWithValue("code", "PASSAGE_IMPOSSIBLE");
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.PREPARATION, false, null, DIRECTEUR, p))
                .hasFieldOrPropertyWithValue("code", "PASSAGE_IMPOSSIBLE");
    }

    @Test
    void cloture_refusee_avec_ligne_soumise() {
        CampagneRapport c = campagne(EtapeCampagne.REVUE, true);
        // une ligne soumise = un contrôle bloquant LIGNES_SOUMISES
        List<Passage> p = passages(c, sections("SOUMIS"), 1L);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.CLOTUREE, false, null, DIRECTEUR, p))
                .hasFieldOrPropertyWithValue("code", "CONDITIONS_NON_REMPLIES");
    }

    // ── Passages forcés ──────────────────────────────────────────────

    @Test
    void passage_force_par_le_directeur_avec_motif() {
        CampagneRapport c = campagne(EtapeCampagne.PREPARATION, false);
        RegleCampagne.Decision d = RegleCampagne.verifier(c, EtapeCampagne.SAISIE, true, "Ouverture anticipée",
                DIRECTEUR, passages(c, List.of(), 0L));
        assertThat(d.force()).isTrue();
        assertThat(d.vers()).isEqualTo(EtapeCampagne.SAISIE);
    }

    @Test
    void forcage_refuse_a_l_administrateur_et_sans_motif() {
        CampagneRapport c = campagne(EtapeCampagne.PREPARATION, false);
        List<Passage> p = passages(c, List.of(), 0L);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.SAISIE, true, "motif", ADMIN, p))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.SAISIE, true, "  ", DIRECTEUR, p))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("motif");
    }

    @Test
    void cloture_forcee_impossible_avec_un_controle_bloquant() {
        CampagneRapport c = campagne(EtapeCampagne.REVUE, true);
        List<Passage> p = passages(c, sections("SOUMIS"), 1L);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.CLOTUREE, true, "Clôture urgente", DIRECTEUR, p))
                .isInstanceOf(RegleRapportException.class)
                .hasFieldOrPropertyWithValue("code", "CONDITION_IMPERATIVE")
                .hasMessageContaining("Aucun contrôle bloquant");
    }

    @Test
    void cloture_forcee_possible_si_seul_le_budget_manque() {
        CampagneRapport c = campagne(EtapeCampagne.REVUE, true);
        List<Progression> s = new ArrayList<>(sections("VALIDE"));
        s.set(17, new Progression("F18", 0, 0, 0, 0, 0, false, null, 0, null));
        RegleCampagne.Decision d = RegleCampagne.verifier(c, EtapeCampagne.CLOTUREE, true, "Budget transmis à part",
                DIRECTEUR, passages(c, s, 0L));
        assertThat(d.force()).isTrue();
    }

    // ── Réouverture ──────────────────────────────────────────────────

    @Test
    void reouverture_par_le_directeur_avec_motif() {
        CampagneRapport c = campagne(EtapeCampagne.CLOTUREE, true);
        List<Passage> p = passages(c, sections("VALIDE"), 0L);
        RegleCampagne.Decision d = RegleCampagne.verifier(c, EtapeCampagne.REVUE, false, "Erreur sur F4", DIRECTEUR, p);
        assertThat(d.reouverture()).isTrue();

        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.REVUE, false, "Erreur", ADMIN, p))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.REVUE, false, null, DIRECTEUR, p))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> RegleCampagne.verifier(c, EtapeCampagne.SAISIE, false, "x", DIRECTEUR, p))
                .hasFieldOrPropertyWithValue("code", "PASSAGE_IMPOSSIBLE");
    }
}
