package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.exception.MotDePasseIncorrectException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.RefreshToken;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private final CompteRepository    compteRepository;
    private final DomaineRepository   domaineRepository;       // ← NOUVEAU
    private final PasswordEncoder     passwordEncoder;
    private final JwtService          jwtService;
    private final AuthenticationManager authenticationManager;
    private final RefreshTokenService refreshTokenService;

    // =========================================================================
    //  INSCRIPTION
    // =========================================================================

    @Transactional
    public AuthResponse inscrire(InscriptionRequest request) {

        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException(
                    "Email déjà utilisé : " + request.getEmail());
        }

        // Résoudre les domaines d'intérêt si fournis
        List<Domaine> domaines = resoudreDomaines(request.getDomaineIds());

        Compte compte = Compte.builder()
                .nom(request.getNom())
                .prenom(request.getPrenom())
                .email(request.getEmail())
                .motDePasse(passwordEncoder.encode(request.getMotDePasse()))
                .role(Role.ROLE_UTILISATEUR)
                .actif(true)
                .domainesInterets(domaines)          // ← NOUVEAU
                .build();

        compteRepository.save(compte);
        log.info("Nouvel utilisateur inscrit : {} — {} domaine(s) sélectionné(s)",
                compte.getEmail(), domaines.size());

        return construireAuthResponse(compte);
    }

    // =========================================================================
    //  CONNEXION
    // =========================================================================

    public AuthResponse connecter(ConnexionRequest request) {
        Authentication auth = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getEmail(),
                        request.getMotDePasse()));

        Compte compte = (Compte) auth.getPrincipal();
        log.info("Connexion réussie : {}", compte.getEmail());

        return construireAuthResponse(compte);
    }

    // =========================================================================
    //  REFRESH TOKEN
    // =========================================================================

    public AuthResponse rafraichirToken(RefreshTokenRequest request) {
        RefreshToken refreshToken =
                refreshTokenService.trouverParToken(request.getRefreshToken());
        refreshTokenService.verifierExpiration(refreshToken);

        Compte compte = refreshToken.getCompte();
        String newAccessToken = jwtService.generateToken(compte);

        return construireAuthResponse(compte, newAccessToken, refreshToken.getToken());
    }

    // =========================================================================
    //  DÉCONNEXION
    // =========================================================================

    @Transactional
    public void deconnecter(Compte compte) {
        refreshTokenService.supprimerParCompte(compte);
        log.info("Déconnexion : {}", compte.getEmail());
    }

    // =========================================================================
    //  MODIFIER PROFIL
    // =========================================================================

    @Transactional
    public Compte modifierProfil(Compte compte, String nom, String prenom, String email) {
        compte.setNom(nom);
        compte.setPrenom(prenom);
        compte.setEmail(email);
        return compteRepository.save(compte);
    }

    // =========================================================================
    //  CHANGER MOT DE PASSE
    // =========================================================================

    @Transactional
    public void changerMotDePasse(Compte compte, ChangerMotDePasseRequest request) {
        if (!passwordEncoder.matches(
                request.getAncienMotDePasse(), compte.getMotDePasse())) {
            throw new MotDePasseIncorrectException(
                    "L'ancien mot de passe est incorrect.");
        }
        compte.setMotDePasse(
                passwordEncoder.encode(request.getNouveauMotDePasse()));
        compte.setMotDePasseProvisoire(false);
        compteRepository.save(compte);
        // Forcer la reconnexion (refresh token invalidé)
        refreshTokenService.supprimerParCompte(compte);
    }

    // =========================================================================
    //  DOMAINES D'INTÉRÊT  ← NOUVEAU BLOC
    // =========================================================================

    /**
     * Retourner les domaines d'intérêt du compte connecté.
     */
    @Transactional(readOnly = true)
    public List<DomaineSimpleDto> obtenirDomainesInterets(Compte compte) {
        // Recharger depuis la BDD pour éviter les sessions Hibernate fermées
        Compte fresh = compteRepository.findByEmailAvecDomaines(compte.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Compte introuvable."));

        return fresh.getDomainesInterets().stream()
                .map(d -> new DomaineSimpleDto(d.getId(), d.getNom(), d.getDescription()))
                .toList();
    }

    /**
     * Remplacer entièrement les domaines d'intérêt du compte connecté.
     */
    @Transactional
    public List<DomaineSimpleDto> mettreAJourDomainesInterets(Compte compte,
                                                              List<Long> domaineIds) {
        List<Domaine> domaines = resoudreDomaines(domaineIds);

        // Recharger le compte avec la session Hibernate active
        Compte fresh = compteRepository.findById(compte.getId())
                .orElseThrow(() -> new IllegalArgumentException("Compte introuvable."));

        fresh.setDomainesInterets(domaines);
        compteRepository.save(fresh);

        log.info("Domaines mis à jour pour {} : {} domaine(s)",
                compte.getEmail(), domaines.size());

        return domaines.stream()
                .map(d -> new DomaineSimpleDto(d.getId(), d.getNom(), d.getDescription()))
                .toList();
    }

    // =========================================================================
    //  CRÉATION PAR ADMIN
    // =========================================================================

    @Transactional
    public AuthResponse creerCompteAdmin(CreationCompteAdminRequest request) {
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException(
                    "Email déjà utilisé : " + request.getEmail());
        }
        Compte compte = buildCompteAdmin(request);
        compteRepository.save(compte);
        return construireAuthResponse(compte);
    }

    @Transactional
    public Compte creerCompteAdminn(CreationCompteAdminRequest request) {
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException(
                    "Email déjà utilisé : " + request.getEmail());
        }
        return compteRepository.save(buildCompteAdmin(request));
    }

    // =========================================================================
    //  HELPERS PRIVÉS
    // =========================================================================

    @Transactional
    public AuthResponse regenererTokens(Compte compte) {
        refreshTokenService.supprimerParCompte(compte);
        return construireAuthResponse(compte);
    }

    /** Vérifie que tous les IDs existent et les retourne. */
    private List<Domaine> resoudreDomaines(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return new ArrayList<>();

        List<Domaine> domaines = domaineRepository.findAllById(ids);

        long distincts = ids.stream().distinct().count();
        if (domaines.size() != distincts) {
            throw new IllegalArgumentException(
                    "Un ou plusieurs domaines sont introuvables.");
        }
        return domaines;
    }

    private Compte buildCompteAdmin(CreationCompteAdminRequest request) {
        return Compte.builder()
                .nom(request.getNom())
                .prenom(request.getPrenom())
                .email(request.getEmail())
                .motDePasse(passwordEncoder.encode(request.getMotDePasse()))
                .role(request.getRole() != null
                        ? request.getRole() : Role.ROLE_UTILISATEUR)
                .actif(true)
                .build();
    }

    private AuthResponse construireAuthResponse(Compte compte) {
        String accessToken = jwtService.generateToken(compte);
        RefreshToken refreshToken = refreshTokenService.creerRefreshToken(compte);
        return construireAuthResponse(compte, accessToken, refreshToken.getToken());
    }

    private AuthResponse construireAuthResponse(Compte compte,
                                                String accessToken,
                                                String refreshToken) {
        AuthResponse reponse = new AuthResponse(
                accessToken,
                refreshToken,
                compte.getId(),
                compte.getNom(),
                compte.getPrenom(),
                compte.getEmail(),
                compte.getRole().name()
        );
        reponse.setMotDePasseProvisoire(Boolean.TRUE.equals(compte.getMotDePasseProvisoire()));
        return reponse;
    }
}