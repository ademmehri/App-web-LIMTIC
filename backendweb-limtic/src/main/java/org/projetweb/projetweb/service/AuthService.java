package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.AuthDtoss.CompteDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.exception.CompteDesactiveException;
import org.projetweb.projetweb.exception.MotDePasseIncorrectException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.RefreshToken;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.security.limite.LimiteurConnexion;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.AuthenticationException;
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
    private final LimiteurConnexion   limiteurConnexion;
    private final AuditService        audit;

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
        audit.enregistrer(EvenementAudit.de(ActionAudit.CREATION, TypeAudit.COMPTE, compte.getId(), compte.getEmail())
                .par(compte).motif("Inscription").apres(CompteDto.de(compte)));
        log.info("Nouvel utilisateur inscrit : {} — {} domaine(s) sélectionné(s)",
                compte.getEmail(), domaines.size());

        return construireAuthResponse(compte);
    }

    // =========================================================================
    //  CONNEXION
    // =========================================================================

    /**
     * Contrat d'erreur (Y-21.2) : 401 unique pour un e-mail inconnu ou un mot de passe faux,
     * 403 COMPTE_DESACTIVE seulement si le mot de passe est correct (sinon on révélerait
     * l'existence du compte), 429 après trop d'échecs pour l'e-mail ou l'adresse IP.
     */
    public AuthResponse connecter(ConnexionRequest request, String ip) {
        String email = request.getEmail();
        try {
            limiteurConnexion.verifier(email, ip);
        } catch (RuntimeException e) {
            echecConnexion(email, "Trop de tentatives");
            throw e;
        }

        Authentication auth;
        try {
            auth = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.getMotDePasse()));
        } catch (LockedException | DisabledException e) {
            // Les contrôles de statut passent avant le mot de passe : on le vérifie ici.
            boolean motDePasseCorrect = compteRepository.findByEmail(email)
                    .map(c -> passwordEncoder.matches(request.getMotDePasse(), c.getMotDePasse()))
                    .orElse(false);
            if (motDePasseCorrect) {
                echecConnexion(email, "Compte désactivé");
                throw new CompteDesactiveException();
            }
            limiteurConnexion.echec(email, ip);
            echecConnexion(email, "Identifiants invalides");
            throw new BadCredentialsException("Identifiants invalides");
        } catch (AuthenticationException e) {
            limiteurConnexion.echec(email, ip);
            echecConnexion(email, "Identifiants invalides");
            throw new BadCredentialsException("Identifiants invalides");
        }

        Compte compte = (Compte) auth.getPrincipal();
        limiteurConnexion.succes(email, ip);
        log.info("Connexion réussie : compte [id={}]", compte.getId());
        audit.enregistrer(EvenementAudit.de(ActionAudit.CONNEXION, TypeAudit.COMPTE, compte.getId(), compte.getEmail())
                .par(compte));

        return construireAuthResponse(compte);
    }

    /** Connexion refusée : e-mail saisi (jamais le mot de passe), sans compte associé. */
    private void echecConnexion(String email, String raison) {
        audit.enregistrer(EvenementAudit.de(ActionAudit.CONNEXION_ECHOUEE, TypeAudit.COMPTE, null, email)
                .motif(raison).origine(OrigineAudit.BACK_OFFICE));
    }

    // =========================================================================
    //  REFRESH TOKEN
    // =========================================================================

    public AuthResponse rafraichirToken(RefreshTokenRequest request) {
        RefreshToken refreshToken =
                refreshTokenService.trouverParToken(request.getRefreshToken());
        refreshTokenService.verifierExpiration(refreshToken);

        Compte compte = refreshToken.getCompte();
        if (!compte.isActif()) {
            refreshTokenService.supprimerParCompte(compte);
            throw new CompteDesactiveException();
        }
        String newAccessToken = jwtService.generateToken(compte);

        return construireAuthResponse(compte, newAccessToken, refreshToken.getToken());
    }

    // =========================================================================
    //  DÉCONNEXION
    // =========================================================================

    @Transactional
    public void deconnecter(Compte compte) {
        if (compte == null) return; // jeton absent ou expiré : rien à invalider
        refreshTokenService.supprimerParCompte(compte);
        log.info("Déconnexion : {}", compte.getEmail());
        audit.enregistrer(EvenementAudit.de(ActionAudit.DECONNEXION, TypeAudit.COMPTE, compte.getId(), compte.getEmail())
                .par(compte));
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
        // Changement forcé d'un mot de passe provisoire (BUG-13) : le nouveau doit être différent
        if (request.getNouveauMotDePasse().equals(request.getAncienMotDePasse())) {
            throw new IllegalArgumentException("Le nouveau mot de passe doit être différent de l'ancien.");
        }
        compte.setMotDePasse(
                passwordEncoder.encode(request.getNouveauMotDePasse()));
        compte.setMotDePasseProvisoire(false);
        compteRepository.save(compte);
        // Forcer la reconnexion (refresh token invalidé)
        refreshTokenService.supprimerParCompte(compte);
        audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, TypeAudit.COMPTE, compte.getId(), compte.getEmail())
                .par(compte).motif("Mot de passe modifié"));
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
        reponse.setExpiresIn(jwtService.getExpirationSecondes());
        return reponse;
    }
}