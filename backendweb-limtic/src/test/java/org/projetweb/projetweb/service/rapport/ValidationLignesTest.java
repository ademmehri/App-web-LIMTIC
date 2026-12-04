package org.projetweb.projetweb.service.rapport;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.EvenementLigne;
import org.projetweb.projetweb.model.rapport.Ouvrage;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.repository.rapport.EvenementLigneRepository;
import org.projetweb.projetweb.service.WorkflowService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/**
 * Cycle d'une ligne du rapport par le WorkflowService d'Iheb : rejet sans motif refusé, auto-validation
 * refusée (sauf directeur), étape de la campagne respectée, historique écrit.
 */
class ValidationLignesTest {

    static final Compte AUTEUR = compte(10L, "auteur@limtic.tn", Role.ROLE_ADMIN);
    static final Compte AUTRE_ADMIN = compte(11L, "admin2@limtic.tn", Role.ROLE_ADMIN);
    static final Compte DIRECTEUR = compte(3L, "dir@limtic.tn", Role.ROLE_DIRECTEUR);
    static final Compte CHERCHEUR = compte(20L, "chercheur@limtic.tn", Role.ROLE_MODERATEUR);

    static Compte compte(Long id, String email, Role role) {
        return Compte.builder().id(id).nom("Nom" + id).prenom("P").email(email).role(role).actif(true).build();
    }

    final CampagneRapport campagne = new CampagneRapport();
    final List<EvenementLigne> evenements = new ArrayList<>();
    WorkflowService workflow;
    Ouvrage ouvrage;

    @BeforeEach
    void preparer() {
        campagne.setAnnee(2026);
        campagne.setEtape(EtapeCampagne.SAISIE);
        CampagneRapportRepository campagnes = mock(CampagneRapportRepository.class);
        when(campagnes.findByAnnee(2026)).thenReturn(Optional.of(campagne));
        EvenementLigneRepository repo = mock(EvenementLigneRepository.class);
        when(repo.save(any())).thenAnswer(i -> {
            evenements.add(i.getArgument(0));
            return i.getArgument(0);
        });
        ChercheurRepository chercheurs = mock(ChercheurRepository.class);
        when(chercheurs.findByCompteId(anyLong())).thenReturn(Optional.empty());

        workflow = new WorkflowService(chercheurs, new GardeCampagne(campagnes), new HistoriqueLignes(repo),
                mock(org.projetweb.projetweb.service.audit.AuditService.class));
        ouvrage = new Ouvrage();
        ReflectionTestUtils.setField(ouvrage, "id", 5L);
        ouvrage.setAnneeReference(2026);
        ouvrage.setCreePar(AUTEUR.getEmail());
        ouvrage.setTitre("Apprentissage profond");
        ouvrage.setAuteurs("K. Ben Salah");
        ouvrage.setEditeur("CPU");
        ouvrage.setAnnee(2026);
        ouvrage.setIsbn("9789973000000");
        EntityManager em = mock(EntityManager.class);
        when(em.find(Ouvrage.class, 5L)).thenReturn(ouvrage);
        ReflectionTestUtils.setField(workflow, "em", em);
    }

    void soumis() {
        ouvrage.setStatutValidation(StatutValidation.SOUMIS);
    }

    @Test
    void rejet_sans_motif_refuse() {
        soumis();
        assertThatThrownBy(() -> workflow.rejeter("ouvrages", 5L, " ", AUTRE_ADMIN))
                .isInstanceOf(IllegalArgumentException.class).hasMessage("Le motif de rejet est obligatoire.");
        assertThatThrownBy(() -> workflow.rejeter("ouvrages", 5L, null, AUTRE_ADMIN))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
    }

    @Test
    void rejet_motive_renvoie_en_brouillon_avec_motif_et_historique() {
        soumis();
        workflow.rejeter("ouvrages", 5L, "ISBN erroné", AUTRE_ADMIN);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.BROUILLON);
        assertThat(ouvrage.getMotifRejet()).isEqualTo("ISBN erroné");
        assertThat(LignesRapportService.etat(ouvrage)).isEqualTo("REJETE");
        assertThat(evenements).singleElement().satisfies(e -> {
            assertThat(e.getType()).isEqualTo(EvenementLigne.Type.REJETE);
            assertThat(e.getMotif()).isEqualTo("ISBN erroné");
        });
    }

    @Test
    void validation_par_l_auteur_refusee() {
        soumis();
        assertThatThrownBy(() -> workflow.valider("ouvrages", 5L, AUTEUR))
                .isInstanceOf(AccessDeniedException.class).hasMessageContaining("votre propre saisie");
        assertThatThrownBy(() -> workflow.rejeter("ouvrages", 5L, "motif", AUTEUR))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
    }

    @Test
    void le_directeur_peut_valider_sa_propre_saisie() {
        ouvrage.setCreePar(DIRECTEUR.getEmail());
        soumis();
        workflow.valider("ouvrages", 5L, DIRECTEUR);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.VALIDE);
        assertThat(ouvrage.getValidePar()).isEqualTo(DIRECTEUR.getEmail());
    }

    @Test
    void validation_par_un_autre_administrateur() {
        soumis();
        workflow.valider("ouvrages", 5L, AUTRE_ADMIN);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.VALIDE);
        assertThat(evenements).extracting(EvenementLigne::getType).containsExactly(EvenementLigne.Type.VALIDE);
    }

    @Test
    void un_chercheur_ne_valide_pas() {
        soumis();
        assertThatThrownBy(() -> workflow.valider("ouvrages", 5L, CHERCHEUR)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void soumission_refusee_en_preparation_et_apres_cloture() {
        campagne.setEtape(EtapeCampagne.PREPARATION);
        assertThatThrownBy(() -> workflow.soumettre("ouvrages", 5L, AUTEUR))
                .isInstanceOf(RegleRapportException.class).hasMessageContaining("préparation");
        campagne.setEtape(EtapeCampagne.CLOTUREE);
        assertThatThrownBy(() -> workflow.soumettre("ouvrages", 5L, AUTEUR))
                .isInstanceOf(RegleRapportException.class).hasMessageContaining("clôturée");
    }

    @Test
    void pendant_la_revue_seule_une_ligne_rejetee_se_soumet() {
        campagne.setEtape(EtapeCampagne.REVUE);
        assertThatThrownBy(() -> workflow.soumettre("ouvrages", 5L, AUTEUR)).isInstanceOf(RegleRapportException.class);
        ouvrage.setMotifRejet("Éditeur à corriger");
        workflow.soumettre("ouvrages", 5L, AUTEUR);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
        assertThat(ouvrage.getMotifRejet()).isNull();
    }

    @Test
    void un_chercheur_ne_soumet_que_ses_lignes_et_retire_les_siennes() {
        assertThatThrownBy(() -> workflow.soumettre("ouvrages", 5L, CHERCHEUR)).isInstanceOf(AccessDeniedException.class);
        ouvrage.setCreePar(CHERCHEUR.getEmail());
        workflow.soumettre("ouvrages", 5L, CHERCHEUR);
        workflow.retirer("ouvrages", 5L, CHERCHEUR);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.BROUILLON);
        assertThat(evenements).extracting(EvenementLigne::getType)
                .containsExactly(EvenementLigne.Type.SOUMIS, EvenementLigne.Type.BROUILLON);
    }

    @Test
    void champs_obligatoires_verifies_a_la_soumission() {
        ouvrage.setIsbn(null);
        assertThatThrownBy(() -> workflow.soumettre("ouvrages", 5L, AUTEUR))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("ISBN");
    }

    @Test
    void annee_sans_campagne_non_contrainte() {
        ouvrage.setAnneeReference(2019);
        workflow.soumettre("ouvrages", 5L, AUTEUR);
        assertThat(ouvrage.getStatutValidation()).isEqualTo(StatutValidation.SOUMIS);
    }
}
