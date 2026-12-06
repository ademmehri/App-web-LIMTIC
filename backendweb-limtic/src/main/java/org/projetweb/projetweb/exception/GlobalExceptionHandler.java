package org.projetweb.projetweb.exception;



import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    // ─── Email déjà utilisé ────────────────────────────────────────────────
    @ExceptionHandler(CompteDejaExistantException.class)
    public ResponseEntity<Map<String, Object>> handleCompteDejaExistant(
            CompteDejaExistantException ex,
            HttpServletRequest request) {

        return ResponseEntity
                .status(HttpStatus.CONFLICT)  // 409
                .body(buildError(409, "Email déjà utilisé",
                        ex.getMessage(), request.getRequestURI()));
    }

    // ─── Mot de passe incorrect ────────────────────────────────────────────
    @ExceptionHandler(MotDePasseIncorrectException.class)
    public ResponseEntity<Map<String, Object>> handleMotDePasseIncorrect(
            MotDePasseIncorrectException ex,
            HttpServletRequest request) {

        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)  // 400
                .body(buildError(400, "Mot de passe incorrect",
                        ex.getMessage(), request.getRequestURI()));
    }

    // ─── Refresh token invalide ────────────────────────────────────────────
    @ExceptionHandler(TokenRefreshException.class)
    public ResponseEntity<Map<String, Object>> handleTokenRefresh(
            TokenRefreshException ex,
            HttpServletRequest request) {

        return ResponseEntity
                .status(HttpStatus.UNAUTHORIZED)  // 401
                .body(buildError(401, "Token invalide ou expiré",
                        ex.getMessage(), request.getRequestURI()));
    }

    // ─── Erreurs de validation @Valid ──────────────────────────────────────
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(
            MethodArgumentNotValidException ex,
            HttpServletRequest request) {

        // Récupère tous les champs invalides
        Map<String, String> erreurs = new HashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            erreurs.put(fieldError.getField(), fieldError.getDefaultMessage());
        }

        Map<String, Object> body = buildError(400, "Données invalides",
                "Veuillez corriger les champs indiqués.", request.getRequestURI());
        body.put("erreurs", erreurs);

        return ResponseEntity.badRequest().body(body);
    }

    // ─── IllegalArgumentException (domaines invalides, etc.) ──────────────
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleIllegalArgument(
            IllegalArgumentException ex,
            HttpServletRequest request) {

        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(buildError(400, "Requête invalide",
                        ex.getMessage(), request.getRequestURI()));
    }

    // ─── Connexion : identifiants invalides (message unique, Y-21.2) ─────────
    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<Map<String, Object>> handleBadCredentials(
            BadCredentialsException ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(buildError(401, "Identifiants invalides",
                        "E-mail ou mot de passe incorrect.", request.getRequestURI()));
    }

    // ─── Connexion : compte désactivé ──────────────────────────────────────
    @ExceptionHandler(CompteDesactiveException.class)
    public ResponseEntity<Map<String, Object>> handleCompteDesactive(
            CompteDesactiveException ex, HttpServletRequest request) {
        Map<String, Object> body = buildError(403, "Compte désactivé", ex.getMessage(), request.getRequestURI());
        body.put("code", "COMPTE_DESACTIVE");
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(body);
    }

    // ─── Trop de tentatives (429 + Retry-After) ────────────────────────────
    @ExceptionHandler(TropDeTentativesException.class)
    public ResponseEntity<Map<String, Object>> handleTropDeTentatives(
            TropDeTentativesException ex, HttpServletRequest request) {
        Map<String, Object> body = buildError(429, "Trop de tentatives", ex.getMessage(), request.getRequestURI());
        body.put("code", "TROP_DE_TENTATIVES");
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.getAttenteSecondes()))
                .body(body);
    }

    // ─── Droits insuffisants (@PreAuthorize, contrôle de propriété) ────────
    // Un visiteur non connecté reçoit 401, comme pour les routes protégées par SecurityConfig.
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, Object>> handleAccessDenied(
            AccessDeniedException ex, HttpServletRequest request) {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !a.isAuthenticated() || a instanceof AnonymousAuthenticationToken) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(buildError(401, "Non autorisé",
                            "Authentification erronée. Veuillez vous connecter.", request.getRequestURI()));
        }
        String message = ex instanceof AuthorizationDeniedException || ex.getMessage() == null
                ? "Accès refusé : droits insuffisants." : ex.getMessage();
        Map<String, Object> body = buildError(403, "Accès refusé", message, request.getRequestURI());
        body.put("code", "ACCES_REFUSE");
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(body);
    }

    // ─── Helper ────────────────────────────────────────────────────────────
    private Map<String, Object> buildError(int statut, String erreur,
                                           String message, String chemin) {
        Map<String, Object> body = new HashMap<>();
        body.put("statut", statut);
        body.put("erreur", erreur);
        body.put("message", message);
        body.put("chemin", chemin);
        body.put("timestamp", LocalDateTime.now().toString());
        return body;
    }
    // ─── Chercheur / Ressource introuvable ────────────────────────────────
    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<Map<String, Object>> handleResourceNotFound(
            ResourceNotFoundException ex,
            HttpServletRequest request) {

        return ResponseEntity
                .status(HttpStatus.NOT_FOUND)  // 404
                .body(buildError(404, "Ressource introuvable",
                        ex.getMessage(), request.getRequestURI()));
    }

    // ─── IA locale indisponible ────────────────────────────────────────────
    @ExceptionHandler(IaIndisponibleException.class)
    public ResponseEntity<Map<String, Object>> handleIaIndisponible(
            IaIndisponibleException ex,
            HttpServletRequest request) {

        return ResponseEntity
                .status(HttpStatus.SERVICE_UNAVAILABLE)  // 503
                .body(buildError(503, "IA indisponible", ex.getMessage(), request.getRequestURI()));
    }

    // ─── Domaines introuvables ─────────────────────────────────────────────
    @ExceptionHandler(DomaineIntrouvableException.class)
    public ResponseEntity<Map<String, Object>> handleDomaineIntrouvable(
            DomaineIntrouvableException ex,
            HttpServletRequest request) {

        Map<String, Object> body = buildError(404, "Domaines introuvables",
                ex.getMessage(), request.getRequestURI());
        body.put("idsInvalides", ex.getIdsInvalides());  // liste précise des IDs

        return ResponseEntity
                .status(HttpStatus.NOT_FOUND)
                .body(body);
    }
}
