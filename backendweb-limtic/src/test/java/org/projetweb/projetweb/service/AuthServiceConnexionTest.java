package org.projetweb.projetweb.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.AuthDtoss.AuthResponse;
import org.projetweb.projetweb.dto.AuthDtoss.ConnexionRequest;
import org.projetweb.projetweb.exception.CompteDesactiveException;
import org.projetweb.projetweb.exception.TropDeTentativesException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.RefreshToken;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.security.limite.LimiteurConnexion;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Contrat d'erreur de POST /api/auth/connexion (Y-21.2) et limitation des tentatives. */
class AuthServiceConnexionTest {

    CompteRepository compteRepository = mock(CompteRepository.class);
    PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
    JwtService jwtService = mock(JwtService.class);
    AuthenticationManager authenticationManager = mock(AuthenticationManager.class);
    RefreshTokenService refreshTokenService = mock(RefreshTokenService.class);
    LimiteurConnexion limiteur = new LimiteurConnexion(5, 15);
    AuthService service;

    final Compte compte = Compte.builder().id(4L).nom("Haddad").prenom("Leïla").email("l.haddad@isi.utm.tn")
            .motDePasse("hash").role(Role.ROLE_MODERATEUR).actif(true).build();

    @BeforeEach
    void init() {
        service = new AuthService(compteRepository, mock(DomaineRepository.class), passwordEncoder, jwtService,
                authenticationManager, refreshTokenService, limiteur, mock(org.projetweb.projetweb.service.audit.AuditService.class));
        when(jwtService.generateToken(any())).thenReturn("jeton-acces");
        when(jwtService.getExpirationSecondes()).thenReturn(86400L);
        when(refreshTokenService.creerRefreshToken(any()))
                .thenReturn(RefreshToken.builder().token("jeton-refresh").build());
    }

    private ConnexionRequest requete(String email, String mdp) {
        ConnexionRequest r = new ConnexionRequest();
        r.setEmail(email);
        r.setMotDePasse(mdp);
        return r;
    }

    @Test
    void connexionReussieRenvoieLesJetonsAuFormatDuFront() {
        when(authenticationManager.authenticate(any()))
                .thenReturn(new UsernamePasswordAuthenticationToken(compte, null, List.of()));

        AuthResponse r = service.connecter(requete("l.haddad@isi.utm.tn", "bon"), "196.203.12.4");

        assertThat(r.getAccessToken()).isEqualTo("jeton-acces");
        assertThat(r.getTokenType()).isEqualTo("Bearer");
        assertThat(r.getExpiresIn()).isEqualTo(86400L);
        assertThat(r.getRole()).isEqualTo("ROLE_MODERATEUR");
    }

    @Test
    void identifiantsInvalidesEtEmailInconnuMemeErreur() {
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("x"));

        assertThatThrownBy(() -> service.connecter(requete("inconnu@x.tn", "faux"), "1.1.1.1"))
                .isInstanceOf(BadCredentialsException.class).hasMessage("Identifiants invalides");
    }

    @Test
    void compteDesactiveAvecBonMotDePasse403() {
        compte.setActif(false);
        when(authenticationManager.authenticate(any())).thenThrow(new LockedException("verrouillé"));
        when(compteRepository.findByEmail("l.haddad@isi.utm.tn")).thenReturn(Optional.of(compte));
        when(passwordEncoder.matches("bon", "hash")).thenReturn(true);

        assertThatThrownBy(() -> service.connecter(requete("l.haddad@isi.utm.tn", "bon"), "1.1.1.1"))
                .isInstanceOf(CompteDesactiveException.class);
    }

    @Test
    void compteDesactiveAvecMauvaisMotDePasseNeRevelePasLeCompte() {
        compte.setActif(false);
        when(authenticationManager.authenticate(any())).thenThrow(new LockedException("verrouillé"));
        when(compteRepository.findByEmail("l.haddad@isi.utm.tn")).thenReturn(Optional.of(compte));
        when(passwordEncoder.matches("faux", "hash")).thenReturn(false);

        assertThatThrownBy(() -> service.connecter(requete("l.haddad@isi.utm.tn", "faux"), "1.1.1.1"))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void cinqEchecsBloquentLaSixiemeTentativeSansInterrogerLaBase() {
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("x"));
        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> service.connecter(requete("l.haddad@isi.utm.tn", "faux"), "1.1.1.1"))
                    .isInstanceOf(BadCredentialsException.class);
        }

        assertThatThrownBy(() -> service.connecter(requete("l.haddad@isi.utm.tn", "bon"), "1.1.1.1")) // même couple IP + e-mail (BUG-35)
                .isInstanceOf(TropDeTentativesException.class)
                .satisfies(e -> assertThat(((TropDeTentativesException) e).getAttenteSecondes()).isPositive());
        verify(authenticationManager, times(5)).authenticate(any());
    }

    @Test
    void refreshRefusePourUnCompteDesactive() {
        compte.setActif(false);
        RefreshToken rt = RefreshToken.builder().token("r").compte(compte)
                .expiryDate(java.time.Instant.now().plusSeconds(60)).build();
        when(refreshTokenService.trouverParToken("r")).thenReturn(rt);
        when(refreshTokenService.verifierExpiration(rt)).thenReturn(rt);
        org.projetweb.projetweb.dto.AuthDtoss.RefreshTokenRequest req = new org.projetweb.projetweb.dto.AuthDtoss.RefreshTokenRequest();
        req.setRefreshToken("r");

        assertThatThrownBy(() -> service.rafraichirToken(req)).isInstanceOf(CompteDesactiveException.class);
        verify(refreshTokenService).supprimerParCompte(compte);
    }
}
