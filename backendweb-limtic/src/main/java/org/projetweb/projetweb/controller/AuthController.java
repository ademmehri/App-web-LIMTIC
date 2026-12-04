package org.projetweb.projetweb.controller;


import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AuthService;
import org.projetweb.projetweb.service.CompteAdminService;
import org.projetweb.projetweb.service.ModeratorService.CaptchaService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;


import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final CompteAdminService compteAdminService;
    private final CaptchaService captchaService;

    /**
     * POST /api/auth/inscription
     * Inscription d'un nouvel utilisateur (§3.3.1)
     */
    @PostMapping("/inscription")
    public ResponseEntity<AuthResponse> inscrire(
            @Valid @RequestBody InscriptionRequest request) {
        // Captcha ALTCHA (BUG-14) : solution valide, non expirée et jamais utilisée.
        if (!captchaService.verifierToken(request.getCaptchaToken())) {
            throw new IllegalArgumentException("Vérification anti-robot invalide ou expirée.");
        }
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(authService.inscrire(request));
    }

    /**
     * POST /api/auth/inscriptionAdmin — réservé au directeur.
     * Mêmes règles que POST /api/admin/comptes (rôle directeur refusé) ; ne renvoie aucun jeton.
     */
    @PostMapping("/inscriptionAdmin")
    @PreAuthorize("hasRole('DIRECTEUR')")
    public ResponseEntity<CompteDto> inscrireAdmin(
            @Valid @RequestBody CreationCompteAdminRequest request) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(compteAdminService.creer(request));
    }

    /**
     * POST /api/auth/connexion
     * 401 identifiants invalides · 403 COMPTE_DESACTIVE · 429 trop de tentatives (Retry-After).
     */
    @PostMapping("/connexion")
    public ResponseEntity<AuthResponse> connecter(
            @Valid @RequestBody ConnexionRequest request,
            HttpServletRequest http) {
        return ResponseEntity.ok(authService.connecter(request, http.getRemoteAddr()));
    }

    /**
     * POST /api/auth/refresh-token
     * Renouveler l'access token via le refresh token
     */
    @PostMapping("/refresh-token")
    public ResponseEntity<AuthResponse> rafraichirToken(
            @Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(authService.rafraichirToken(request));
    }

    /**
     * POST /api/auth/deconnexion
     * Invalider le refresh token
     */
    @PostMapping("/deconnexion")
    public ResponseEntity<Map<String, String>> deconnecter(
            @AuthenticationPrincipal Compte compte) {
        authService.deconnecter(compte);
        return ResponseEntity.ok(Map.of("message", "Déconnexion réussie."));
    }
}
