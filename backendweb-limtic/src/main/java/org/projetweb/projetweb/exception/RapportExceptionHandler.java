package org.projetweb.projetweb.exception;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/** Règles du rapport refusées : 409 { statut, erreur, code, message, chemin, timestamp, details? }. */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class RapportExceptionHandler {

    @ExceptionHandler(RegleRapportException.class)
    public ResponseEntity<Map<String, Object>> regle(RegleRapportException ex, HttpServletRequest request) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("statut", 409);
        body.put("erreur", "Conflit");
        body.put("code", ex.getCode());
        body.put("message", ex.getMessage());
        body.put("chemin", request.getRequestURI());
        body.put("timestamp", LocalDateTime.now().toString());
        if (ex.getDetails() != null) body.put("details", ex.getDetails());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }
}
