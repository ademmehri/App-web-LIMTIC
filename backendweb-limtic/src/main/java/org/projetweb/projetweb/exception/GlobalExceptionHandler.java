package org.projetweb.projetweb.exception;



import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
