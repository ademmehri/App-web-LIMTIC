package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ChercheurDtos.CreationChercheurRequest;
import org.projetweb.projetweb.dto.ChercheurDtos.ModificationChercheurRequest;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.service.ChercheurService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class ChercheurController {

    private final ChercheurService chercheurService;
    private final ChercheurRepository chercheurRepository;

    @GetMapping("/api/admin/chercheurs")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<Chercheur>> listerChercheurs() {
        return ResponseEntity.ok(chercheurService.listerChercheurs());
    }

    @GetMapping("/api/admin/chercheurs/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Chercheur> voirChercheur(@PathVariable Long id) {
        return chercheurService.obtenirChercheur(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/api/admin/chercheurs")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Chercheur> creerChercheur(
            @Valid @RequestBody CreationChercheurRequest request) {
        try {
            return ResponseEntity
                    .status(HttpStatus.CREATED)
                    .body(chercheurService.creerChercheur(request));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @PutMapping("/api/admin/chercheurs/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Chercheur> modifierChercheur(
            @PathVariable Long id,
            @Valid @RequestBody ModificationChercheurRequest request) {
        try {
            return ResponseEntity.ok(chercheurService.modifierChercheur(id, request));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @DeleteMapping("/api/admin/chercheurs/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Map<String, String>> supprimerChercheur(@PathVariable Long id) {
        try {
            chercheurService.supprimerChercheur(id);
            return ResponseEntity.ok(Map.of("message", "Chercheur et compte supprimés."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/api/admin/chercheurs/search")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<Chercheur>> search(@RequestParam(name = "q") String searchTerm) {
        try {
            return ResponseEntity.ok(chercheurService.search(searchTerm));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }
}