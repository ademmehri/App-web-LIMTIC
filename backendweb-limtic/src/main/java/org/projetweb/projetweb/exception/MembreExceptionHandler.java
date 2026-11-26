package org.projetweb.projetweb.exception;

import org.projetweb.projetweb.controller.*;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice(assignableTypes = {
        EtablissementAdminController.class,
        DoctorantAdminController.class,
        MasterienAdminController.class,
        CadreAdminController.class,
        GradeCorpsAdminController.class,
        ChercheurCinAdminController.class,
        EncadrementChercheurController.class,
        TheseAdminController.class,
        MasterSoutenuAdminController.class,
        HabilitationAdminController.class,
        FormulaireWorkflowController.class,
        MesFormulairesChercheurController.class,
        MembreCsvController.class
})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class MembreExceptionHandler {

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> badRequest(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("message", ex.getMessage()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> conflit(DataIntegrityViolationException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message",
                "Opération impossible : l'élément est déjà utilisé ailleurs ou existe déjà."));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> interdit(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message",
                ex.getMessage() != null ? ex.getMessage() : "Accès refusé."));
    }
}