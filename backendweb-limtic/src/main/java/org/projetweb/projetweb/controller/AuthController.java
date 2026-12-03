package org.projetweb.projetweb.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.security.RateLimitService;
import org.projetweb.projetweb.service.AuthService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final int MAX_LOGIN_FAILURES = 5;
    private static final int MAX_AUTH_REQUESTS = 10;
    private static final long WINDOW_SECONDS = 15 * 60L;

    private final AuthService authService;
    private final RateLimitService rateLimitService;

    @PostMapping("/inscription")
    public ResponseEntity<?> inscrire(
            @Valid @RequestBody InscriptionRequest request,
            HttpServletRequest httpRequest) {
        String key = "reg:" + clientIp(httpRequest);
        long retry = rateLimitService.checkAndRecord(key, MAX_AUTH_REQUESTS, WINDOW_SECONDS);
        if (retry > 0) {
            return tooManyRequests(retry);
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.inscrire(request));
    }

    @PostMapping("/inscriptionAdmin")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<AuthResponse> inscrireAdmin(
            @Valid @RequestBody CreationCompteAdminRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.creerCompteAdmin(request));
    }

    @PostMapping("/connexion")
    public ResponseEntity<?> connecter(
            @Valid @RequestBody ConnexionRequest request,
            HttpServletRequest httpRequest) {
        String ipKey = "login-ip:" + clientIp(httpRequest);
        String emailKey = "login-email:" + request.getEmail().toLowerCase();

        long retry = Math.max(
                rateLimitService.checkBlocked(ipKey, MAX_LOGIN_FAILURES, WINDOW_SECONDS),
                rateLimitService.checkBlocked(emailKey, MAX_LOGIN_FAILURES, WINDOW_SECONDS));
        if (retry > 0) {
            return tooManyRequests(retry);
        }

        try {
            AuthResponse res = authService.connecter(request);
            rateLimitService.reset(ipKey);
            rateLimitService.reset(emailKey);
            return ResponseEntity.ok(res);
        } catch (AuthenticationException ex) {
            rateLimitService.recordFailure(ipKey, WINDOW_SECONDS);
            rateLimitService.recordFailure(emailKey, WINDOW_SECONDS);
            throw ex;
        }
    }

    @PostMapping("/google")
    public ResponseEntity<?> connecterGoogle(
            @Valid @RequestBody GoogleAuthRequest request,
            HttpServletRequest httpRequest) {
        String key = "google:" + clientIp(httpRequest);
        long retry = rateLimitService.checkAndRecord(key, MAX_AUTH_REQUESTS, WINDOW_SECONDS);
        if (retry > 0) {
            return tooManyRequests(retry);
        }
        return ResponseEntity.ok(authService.connecterAvecGoogle(request.getCredential()));
    }

    @PostMapping("/mot-de-passe-oublie")
    public ResponseEntity<?> motDePasseOublie(
            @Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest httpRequest) {
        String key = "forgot:" + clientIp(httpRequest);
        long retry = rateLimitService.checkAndRecord(key, MAX_AUTH_REQUESTS, WINDOW_SECONDS);
        if (retry > 0) {
            return tooManyRequests(retry);
        }
        authService.demanderReinitialisationMotDePasse(request.getEmail());
        return ResponseEntity.accepted().body(Map.of(
                "message", "Si un compte existe pour cet e-mail, vous recevrez un lien."));
    }

    @PostMapping("/reinitialiser")
    public ResponseEntity<?> reinitialiser(@Valid @RequestBody ResetPasswordRequest request) {
        try {
            authService.reinitialiserMotDePasse(request.getToken(), request.getNouveauMotDePasse());
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException ex) {
            String code = ex.getMessage();
            String msg = "MOT_DE_PASSE_FAIBLE".equals(code)
                    ? "Le mot de passe doit contenir au moins 8 caractères."
                    : "Jeton invalide, expiré ou déjà utilisé.";
            return ResponseEntity.badRequest().body(Map.of("code", code, "message", msg));
        }
    }

    @PostMapping("/refresh-token")
    public ResponseEntity<AuthResponse> rafraichirToken(
            @Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(authService.rafraichirToken(request));
    }

    @PostMapping("/deconnexion")
    public ResponseEntity<Map<String, String>> deconnecter(
            @AuthenticationPrincipal Compte compte) {
        authService.deconnecter(compte);
        return ResponseEntity.ok(Map.of("message", "Déconnexion réussie."));
    }

    private static ResponseEntity<Map<String, Object>> tooManyRequests(long retryAfterSeconds) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds))
                .body(Map.of(
                        "code", "TROP_DE_TENTATIVES",
                        "message", "Trop de tentatives. Réessayez plus tard.",
                        "retryAfter", retryAfterSeconds
                ));
    }

    private static String clientIp(HttpServletRequest req) {
        return req.getRemoteAddr() != null ? req.getRemoteAddr() : "unknown";
    }
}
