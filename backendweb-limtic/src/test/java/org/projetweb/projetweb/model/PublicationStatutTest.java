package org.projetweb.projetweb.model;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.enums.StatutValidation;

import static org.assertj.core.api.Assertions.assertThat;

/** Cohérence entre statutValidation (workflow) et statut (historique, lu par le frontend et l'IA). */
class PublicationStatutTest {

    private Publication publication(StatutValidation sv, String motif) {
        Publication p = Publication.builder().titre("t").anneePublication(2025).build();
        p.setStatutValidation(sv);
        p.setMotifRejet(motif);
        return p;
    }

    @Test
    void brouillonSansMotifResteBrouillon() {
        Publication p = publication(StatutValidation.BROUILLON, null);
        p.synchroniserStatuts();
        assertThat(p.getStatut()).isEqualTo(StatutPublication.BROUILLON);
    }

    @Test
    void brouillonAvecMotifEstRejete() {
        Publication p = publication(StatutValidation.BROUILLON, "Doublon");
        p.synchroniserStatuts();
        assertThat(p.getStatut()).isEqualTo(StatutPublication.REJETEE);
    }

    @Test
    void souMisEstEnAttente() {
        Publication p = publication(StatutValidation.SOUMIS, null);
        p.synchroniserStatuts();
        assertThat(p.getStatut()).isEqualTo(StatutPublication.EN_ATTENTE);
    }

    @Test
    void valideEtVerrouilleSontPubliees() {
        for (StatutValidation sv : new StatutValidation[]{StatutValidation.VALIDE, StatutValidation.VERROUILLE}) {
            Publication p = publication(sv, null);
            p.synchroniserStatuts();
            assertThat(p.getStatut()).isEqualTo(StatutPublication.PUBLIEE);
        }
    }

    @Test
    void ancienneLignePublieeNeRepasseJamaisEnBrouillon() {
        Publication p = publication(null, null);
        p.setStatut(StatutPublication.PUBLIEE);
        p.synchroniserStatuts();
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.VALIDE);
        assertThat(p.getStatut()).isEqualTo(StatutPublication.PUBLIEE);
    }

    @Test
    void ancienneLigneRejeteeResteRejeteeAvecUnMotif() {
        Publication p = publication(null, null);
        p.setStatut(StatutPublication.REJETEE);
        p.synchroniserStatuts();
        assertThat(p.getStatutValidation()).isEqualTo(StatutValidation.BROUILLON);
        assertThat(p.getMotifRejet()).isEqualTo(Publication.MOTIF_REJET_HISTORIQUE);
        assertThat(p.statutHistoriqueCalcule()).isEqualTo(StatutPublication.REJETEE);
    }
}
