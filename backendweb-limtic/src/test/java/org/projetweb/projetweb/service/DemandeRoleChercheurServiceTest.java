package org.projetweb.projetweb.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.Demande;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.DepotDemande;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DemandeRoleChercheur;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutDemandeRole;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DemandeRoleChercheurRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.mockito.ArgumentCaptor;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.*;

/** Demande de rôle chercheur : dépôt contrôlé, acceptation (rôle + fiche brouillon), refus motivé. */
class DemandeRoleChercheurServiceTest {

    DemandeRoleChercheurRepository demandes = mock(DemandeRoleChercheurRepository.class);
    CompteRepository comptes = mock(CompteRepository.class);
    ChercheurRepository chercheurs = mock(ChercheurRepository.class);
    DomaineRepository domaines = mock(DomaineRepository.class);
    RefreshTokenService refresh = mock(RefreshTokenService.class);
    AuditService audit = mock(AuditService.class);
    DemandeRoleChercheurService service = new DemandeRoleChercheurService(demandes, comptes, chercheurs, domaines, refresh, audit);

    Compte lina = compte(20L, Role.ROLE_UTILISATEUR, "lina.haddad@limtic.test");
    Compte admin = compte(2L, Role.ROLE_ADMIN, "admin@limtic.test");
    Domaine ia = Domaine.builder().id(1L).nom("Intelligence artificielle").build();
    Domaine reseaux = Domaine.builder().id(2L).nom("Réseaux").build();

    static Compte compte(Long id, Role role, String email) {
        return Compte.builder().id(id).nom("Haddad").prenom("Lina").email(email).motDePasse("x").role(role).actif(true).build();
    }

    static DepotDemande depot(String grade, String tel, List<Long> axes) {
        return new DepotDemande(grade, tel, "Université fictive de Tunis", axes, "Membre de l'équipe réseaux depuis 2024.");
    }

    @BeforeEach
    void init() {
        when(domaines.findAllById(anyIterable())).thenAnswer(inv -> {
            List<Domaine> out = new java.util.ArrayList<>();
            for (Object id : (Iterable<?>) inv.getArgument(0)) {
                if (Long.valueOf(1L).equals(id)) out.add(ia);
                if (Long.valueOf(2L).equals(id)) out.add(reseaux);
            }
            return out;
        });
        when(demandes.save(any())).thenAnswer(inv -> { DemandeRoleChercheur d = inv.getArgument(0); d.setId(7L); return d; });
        when(chercheurs.save(any())).thenAnswer(inv -> { Chercheur c = inv.getArgument(0); c.setId(55L); return c; });
    }

    @Test
    void unUtilisateurDeposeUneDemandeEnAttente() {
        Demande d = service.deposer(lina, depot("mc", "+216 71 000 111", List.of(1L, 2L, 2L)));
        assertThat(d.statut()).isEqualTo(StatutDemandeRole.EN_ATTENTE);
        assertThat(d.grade()).isEqualTo("MC");
        assertThat(d.axes()).extracting(a -> a.nom()).containsExactly("Intelligence artificielle", "Réseaux");
    }

    @Test
    void lesDepotsInvalidesSontRefuses() {
        assertThatThrownBy(() -> service.deposer(compte(3L, Role.ROLE_MODERATEUR, "c@x.tn"), depot("MC", "71000111", List.of(1L))))
                .hasMessageContaining("déjà accès");
        assertThatThrownBy(() -> service.deposer(lina, depot("DOYEN", "71000111", List.of(1L)))).hasMessageContaining("Grade");
        assertThatThrownBy(() -> service.deposer(lina, depot("MC", "abc", List.of(1L)))).hasMessageContaining("Téléphone");
        assertThatThrownBy(() -> service.deposer(lina, depot("MC", "71000111", List.of(99L)))).hasMessageContaining("Axe");
        when(chercheurs.existsByTelephone("71000111")).thenReturn(true);
        assertThatThrownBy(() -> service.deposer(lina, depot("MC", "71000111", List.of(1L)))).hasMessageContaining("déjà utilisé");
        when(demandes.existsByCompteIdAndStatut(20L, StatutDemandeRole.EN_ATTENTE)).thenReturn(true);
        assertThatThrownBy(() -> service.deposer(lina, depot("MC", "71000222", List.of(1L)))).hasMessageContaining("déjà en cours");
    }

    private DemandeRoleChercheur enAttente() {
        DemandeRoleChercheur d = new DemandeRoleChercheur();
        d.setId(7L);
        d.setCompte(lina);
        d.setGrade("MA");
        d.setTelephone("71000111");
        d.setInstitution("Université fictive de Tunis");
        d.setDomaineIds("2");
        when(demandes.findById(7L)).thenReturn(Optional.of(d));
        return d;
    }

    @Test
    void accepterDonneLeRoleChercheurEtCreeUneFicheBrouillon() {
        DemandeRoleChercheur d = enAttente();

        Demande r = service.accepter(7L, admin);

        assertThat(lina.getRole()).isEqualTo(Role.ROLE_MODERATEUR);
        ArgumentCaptor<Chercheur> fiche = ArgumentCaptor.forClass(Chercheur.class);
        verify(chercheurs).save(fiche.capture());
        assertThat(fiche.getValue().getCompte()).isSameAs(lina);
        assertThat(fiche.getValue().getGrade()).isEqualTo("MA");
        assertThat(fiche.getValue().getDomaines()).containsExactly(reseaux);
        assertThat(fiche.getValue().getStatutValidation()).isEqualTo(StatutValidation.BROUILLON);
        verify(refresh).supprimerParCompte(lina);
        assertThat(r.statut()).isEqualTo(StatutDemandeRole.ACCEPTEE);
        assertThat(r.chercheurId()).isEqualTo(55L);
        assertThat(d.getTraitePar()).isEqualTo("admin@limtic.test");
    }

    @Test
    void uneFicheDejaRelieeEstConservee() {
        enAttente();
        Chercheur existante = Chercheur.builder().id(40L).compte(lina).telephone("70000000").institution("X").build();
        when(chercheurs.findByCompteId(20L)).thenReturn(Optional.of(existante));
        assertThat(service.accepter(7L, admin).chercheurId()).isEqualTo(40L);
        verify(chercheurs, never()).save(any());
    }

    @Test
    void refuserExigeUnMotifEtUneDemandeTraiteeNeSeRetraitePas() {
        DemandeRoleChercheur d = enAttente();
        assertThatThrownBy(() -> service.refuser(7L, " ", admin)).hasMessageContaining("motif");
        Demande r = service.refuser(7L, "Inconnue de l'équipe réseaux", admin);
        assertThat(r.statut()).isEqualTo(StatutDemandeRole.REFUSEE);
        assertThat(r.motifRefus()).isEqualTo("Inconnue de l'équipe réseaux");
        assertThat(lina.getRole()).isEqualTo(Role.ROLE_UTILISATEUR);
        assertThat(d.getStatut()).isEqualTo(StatutDemandeRole.REFUSEE);
        assertThatThrownBy(() -> service.accepter(7L, admin)).hasMessageContaining("déjà été traitée");
    }

    @Test
    void lesIdentifiantsDAxesSontLusSansErreur() {
        assertThat(DemandeRoleChercheurService.ids("1, 2,x,3")).containsExactly(1L, 2L, 3L);
        assertThat(DemandeRoleChercheurService.joindre(List.of(4L, 5L))).isEqualTo("4,5");
    }
}
