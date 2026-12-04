package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.projetweb.projetweb.dto.AuthDtoss.CompteDto;
import org.projetweb.projetweb.dto.AuthDtoss.CreationCompteAdminRequest;
import org.projetweb.projetweb.dto.AuthDtoss.ModificationCompteRequest;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CompteAdminServiceTest {

    @Mock CompteRepository compteRepository;
    @Mock ChercheurRepository chercheurRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock RefreshTokenService refreshTokenService;
    @Mock org.projetweb.projetweb.service.audit.AuditService audit;
    @InjectMocks CompteAdminService service;

    final Compte admin = compte(2L, Role.ROLE_ADMIN);
    final Compte directeur = compte(3L, Role.ROLE_DIRECTEUR);

    static Compte compte(Long id, Role role) {
        return Compte.builder().id(id).nom("N").prenom("P").email("c" + id + "@limtic.tn")
                .motDePasse("hash").role(role).actif(true).build();
    }

    private void enBase(Compte c) {
        when(compteRepository.findById(c.getId())).thenReturn(Optional.of(c));
        lenient().when(compteRepository.save(c)).thenReturn(c);
    }

    private void ficheDirecteur(Compte lie) {
        Chercheur fiche = new Chercheur();
        fiche.setCompte(lie);
        fiche.setDirecteur(true);
        when(chercheurRepository.findFirstByDirecteurTrue()).thenReturn(Optional.of(fiche));
    }

    // ─── Attribution de ROLE_DIRECTEUR ───────────────────────────────────

    @Test
    void adminPromeutLeCompteDeLaFicheDirecteurSiAucunDirecteur() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);
        ficheDirecteur(cible);
        when(compteRepository.existsByRoleAndActifTrue(Role.ROLE_DIRECTEUR)).thenReturn(false);

        CompteDto r = service.changerRole(10L, "ROLE_DIRECTEUR", admin);

        assertThat(r.role()).isEqualTo("ROLE_DIRECTEUR");
        verify(refreshTokenService).supprimerParCompte(cible);
    }

    @Test
    void adminNePeutPasNommerUnDirecteurQuandIlEnExisteUn() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);
        when(compteRepository.existsByRoleAndActifTrue(Role.ROLE_DIRECTEUR)).thenReturn(true);

        assertThatThrownBy(() -> service.changerRole(10L, "ROLE_DIRECTEUR", admin))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(cible.getRole()).isEqualTo(Role.ROLE_MODERATEUR);
    }

    @Test
    void directeurReserveAuCompteLieALaFicheDirecteur() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);
        ficheDirecteur(compte(99L, Role.ROLE_MODERATEUR));

        assertThatThrownBy(() -> service.changerRole(10L, "ROLE_DIRECTEUR", directeur))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("fiche du directeur");
    }

    @Test
    void directeurImpossibleSansFicheDirecteur() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);
        when(chercheurRepository.findFirstByDirecteurTrue()).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.changerRole(10L, "ROLE_DIRECTEUR", directeur))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void creationAvecRoleDirecteurRefusee() {
        CreationCompteAdminRequest r = new CreationCompteAdminRequest();
        r.setNom("N"); r.setPrenom("P"); r.setEmail("x@limtic.tn"); r.setMotDePasse("motdepasse");
        r.setRole(Role.ROLE_DIRECTEUR);

        assertThatThrownBy(() -> service.creer(r)).isInstanceOf(IllegalArgumentException.class);
        verify(compteRepository, never()).save(any());
    }

    @Test
    void creationParDefautEnUtilisateurEtMotDePasseHache() {
        CreationCompteAdminRequest r = new CreationCompteAdminRequest();
        r.setNom("N"); r.setPrenom("P"); r.setEmail("x@limtic.tn"); r.setMotDePasse("motdepasse");
        when(passwordEncoder.encode("motdepasse")).thenReturn("hash-bcrypt");
        when(compteRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        CompteDto d = service.creer(r);

        assertThat(d.role()).isEqualTo("ROLE_UTILISATEUR");
        verify(compteRepository).save(argThat(c -> "hash-bcrypt".equals(c.getMotDePasse())));
    }

    // ─── Protection du compte du directeur et de soi-même ────────────────

    @Test
    void adminNeModifiePasLeCompteDuDirecteur() {
        Compte dir = compte(30L, Role.ROLE_DIRECTEUR);
        enBase(dir);
        ModificationCompteRequest r = new ModificationCompteRequest("X", "Y", "c30@limtic.tn");

        assertThatThrownBy(() -> service.modifier(30L, r, admin)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.changerActif(30L, false, admin)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.supprimer(30L, admin)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.changerRole(30L, "ROLE_UTILISATEUR", admin))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void personneNeChangeSonPropreRoleNiNeSeDesactive() {
        enBase(admin);
        assertThatThrownBy(() -> service.changerRole(2L, "ROLE_UTILISATEUR", admin))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.changerActif(2L, false, admin))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.supprimer(2L, admin))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void roleInconnuRefuse() {
        assertThatThrownBy(() -> service.changerRole(10L, "ROLE_PIRATE", admin))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Rôle inconnu");
    }

    // ─── PUT /api/admin/comptes/{id} ─────────────────────────────────────

    @Test
    void modificationAvecEmailDejaPrisRefusee() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);
        when(compteRepository.existsByEmail("pris@limtic.tn")).thenReturn(true);

        assertThatThrownBy(() -> service.modifier(10L, new ModificationCompteRequest("N", "P", "pris@limtic.tn"), admin))
                .isInstanceOf(CompteDejaExistantException.class);
    }

    @Test
    void changementDEmailInvalideLesSessions() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);

        CompteDto d = service.modifier(10L, new ModificationCompteRequest(" Haddad ", "Leïla", "nouveau@limtic.tn"), admin);

        assertThat(d.nom()).isEqualTo("Haddad");
        assertThat(d.email()).isEqualTo("nouveau@limtic.tn");
        verify(refreshTokenService).supprimerParCompte(cible);
    }

    @Test
    void memeEmailSansInvalidation() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);

        service.modifier(10L, new ModificationCompteRequest("N", "P", "C10@limtic.tn"), admin);

        verify(refreshTokenService, never()).supprimerParCompte(any());
    }

    @Test
    void desactivationInvalideLesSessions() {
        Compte cible = compte(10L, Role.ROLE_MODERATEUR);
        enBase(cible);

        CompteDto d = service.changerActif(10L, false, admin);

        assertThat(d.actif()).isFalse();
        verify(refreshTokenService).supprimerParCompte(cible);
    }
}
