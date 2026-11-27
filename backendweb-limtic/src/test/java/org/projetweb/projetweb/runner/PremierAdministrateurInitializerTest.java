package org.projetweb.projetweb.runner;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

class PremierAdministrateurInitializerTest {

    CompteRepository repo = mock(CompteRepository.class);
    PasswordEncoder encoder = mock(PasswordEncoder.class);

    PremierAdministrateurInitializer avec(String email, String mdp) {
        return new PremierAdministrateurInitializer(repo, encoder, email, mdp);
    }

    @Test
    void rienSiUnAdministrateurExisteDeja() {
        when(repo.existsByRoleIn(anyCollection())).thenReturn(true);
        assertThat(avec("admin@limtic.tn", "motdepasse-solide").creerSiAucunAdministrateur()).isFalse();
        verify(repo, never()).save(any());
    }

    @Test
    void rienSansVariables() {
        assertThat(avec("", "").creerSiAucunAdministrateur()).isFalse();
        verify(repo, never()).save(any());
    }

    @Test
    void creeUnAdministrateurAvecMotDePasseHacheEtProvisoire() {
        when(encoder.encode("motdepasse-solide")).thenReturn("hash-bcrypt");

        assertThat(avec(" admin@limtic.tn ", "motdepasse-solide").creerSiAucunAdministrateur()).isTrue();

        verify(repo).save(argThat((Compte c) -> c.getRole() == Role.ROLE_ADMIN
                && "admin@limtic.tn".equals(c.getEmail())
                && "hash-bcrypt".equals(c.getMotDePasse())
                && c.isActif()
                && Boolean.TRUE.equals(c.getMotDePasseProvisoire())));
    }

    @Test
    void motDePasseTropCourtEchecClair() {
        assertThatThrownBy(() -> avec("admin@limtic.tn", "court").creerSiAucunAdministrateur())
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("ADMIN_PASSWORD");
    }

    @Test
    void emailInvalideEchecClair() {
        assertThatThrownBy(() -> avec("pas-un-email", "motdepasse-solide").creerSiAucunAdministrateur())
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("ADMIN_EMAIL");
    }

    @Test
    void compteExistantJamaisPromu() {
        when(repo.existsByEmail("chercheur@limtic.tn")).thenReturn(true);
        assertThat(avec("chercheur@limtic.tn", "motdepasse-solide").creerSiAucunAdministrateur()).isFalse();
        verify(repo, never()).save(any());
    }
}
