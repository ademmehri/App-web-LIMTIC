package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ImportService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Assistant d'import : vérification, import, suivi de la tâche, annulation (24 h). */
@RestController
@RequestMapping("/api/import")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE')")
public class ImportController {

    private final ImportService service;

    @PostMapping("/{type}/verification")
    public Map<String, Object> verifier(@PathVariable String type, @RequestBody Map<String, Object> corps,
                                        @AuthenticationPrincipal Compte moi) {
        return service.verifier(type, corps, moi);
    }

    @PostMapping("/{type}")
    public Map<String, Object> importer(@PathVariable String type, @RequestBody Map<String, Object> corps,
                                        @AuthenticationPrincipal Compte moi) {
        return service.importer(type, corps, moi);
    }

    @GetMapping("/taches/{id}")
    public Map<String, Object> tache(@PathVariable String id) {
        return service.tache(id);
    }

    @DeleteMapping("/{importId}")
    public ResponseEntity<Void> annuler(@PathVariable Long importId, @AuthenticationPrincipal Compte moi) {
        service.annuler(importId, moi);
        return ResponseEntity.noContent().build();
    }
}
