package org.projetweb.projetweb.controller;


import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;


import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    /**
     * POST /api/auth/inscription
     * Inscription d'un nouvel utilisateur (§3.3.1)
     */
    @PostMapping("/inscription")
    public ResponseEntity<AuthResponse> inscrire(
            @Valid @RequestBody InscriptionRequest request) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(authService.inscrire(request));
    }

    /**
     * POST /api/auth/inscriptionAdmin
     * Inscription d'un nouvel admin (§3.3.1)
     */
    @PostMapping("/inscriptionAdmin")
    public ResponseEntity<AuthResponse> inscrireAdmin(
            @Valid @RequestBody CreationCompteAdminRequest request) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(authService.creerCompteAdmin(request));
    }

    /**
     * POST /api/auth/connexion
     * Connexion et obtention du JWT
     */
    @PostMapping("/connexion")
    public ResponseEntity<AuthResponse> connecter(
            @Valid @RequestBody ConnexionRequest request) {
        return ResponseEntity.ok(authService.connecter(request));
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
