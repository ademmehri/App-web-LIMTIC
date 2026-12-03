package org.projetweb.projetweb.model;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.TypePublication;

import static org.assertj.core.api.Assertions.assertThat;

/** Champs obligatoires à la soumission, selon le type (utilisés aussi par WorkflowService). */
class PublicationChampsManquantsTest {

    private Publication base(TypePublication type) {
        Publication p = Publication.builder().titre("Titre").anneePublication(2024).build();
        p.setTypePublication(type);
        return p;
    }

    private void ajouterAuteur(Publication p) {
        AuteurPublication a = new AuteurPublication();
        a.setOrdre(1);
        a.setNomExterne("Dupont");
        p.getAuteurs().add(a);
    }

    @Test
    void articleExigeAuteursJournalEtIndexation() {
        Publication p = base(TypePublication.ARTICLE_JOURNAL);
        assertThat(p.champsManquantsFormulaire()).containsExactly("auteurs", "journal", "indexation");

        ajouterAuteur(p);
        p.setJournal(Journal.builder().nom("J").build());
        p.setIndexation(Indexation.SCOPUS);
        assertThat(p.champsManquantsFormulaire()).isEmpty();
    }

    @Test
    void conferenceInternationaleExigeConferenceEtIndexation() {
        Publication p = base(TypePublication.CONF_INTERNATIONALE);
        ajouterAuteur(p);
        assertThat(p.champsManquantsFormulaire()).containsExactly("conférence", "indexation");
    }

    @Test
    void chapitreExigeUnEditeurEtRapportTechniqueRienDePlus() {
        Publication c = base(TypePublication.CHAPITRE);
        ajouterAuteur(c);
        assertThat(c.champsManquantsFormulaire()).containsExactly("éditeur");

        Publication r = base(TypePublication.RAPPORT_TECHNIQUE);
        ajouterAuteur(r);
        assertThat(r.champsManquantsFormulaire()).isEmpty();
    }

    @Test
    void ancienneLigneSansTypeEstTraiteeCommeUnArticle() {
        Publication p = base(null);
        assertThat(p.typeEffectif()).isEqualTo(TypePublication.ARTICLE_JOURNAL);
    }
}
