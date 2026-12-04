package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.DomaineDtos.CreationDomaineRequest;
import org.projetweb.projetweb.dto.DomaineDtos.ModificationDomaineRequest;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.service.DomaineService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class DomaineController {

    private final DomaineService DomaineService;
    private final DomaineRepository DomaineRepository;

    // === ESPACE ADMIN — /api/admin/domaines ===

    /**
     * GET /api/domaines
     * Lister tous les domaines
     */
    @GetMapping("/api/domaines")
    //@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<Domaine>> listerDomaines() {
        return ResponseEntity.ok(DomaineService.listerDomaines());
    }

    /**
     * GET /api/voir/domaines/{id}
     * Voir le détail d'un domaine
     */
    @GetMapping("/api/voir/domaines/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Domaine> voirDomaine(@PathVariable Long id) {
        return DomaineRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * POST /api/admin/domaines
     * Créer un nouveau domaine
     */
    @PostMapping("/api/admin/domaines")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Domaine> creerDomaine(
            @Valid @RequestBody CreationDomaineRequest request) {
        try {
            Domaine domaine = DomaineService.creerDomaine(request);
            return ResponseEntity
                    .status(HttpStatus.CREATED)
                    .body(domaine);
        } catch (IllegalArgumentException e) {
            return ResponseEntity
                    .status(HttpStatus.BAD_REQUEST)
                    .build();
        }
    }

    /**
     * PUT /api/admin/domaines/{id}
     * Modifier un domaine existant
     */
    @PutMapping("/api/admin/domaines/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Domaine> modifierDomaine(
            @PathVariable Long id,
            @Valid @RequestBody ModificationDomaineRequest request) {
        try {
            Domaine domaine = DomaineService.modifierDomaine(id, request);
            return ResponseEntity.ok(domaine);
        } catch (IllegalArgumentException e) {
            return ResponseEntity
                    .status(HttpStatus.BAD_REQUEST)
                    .build();
        }
    }

    /**
     * DELETE /api/admin/domaines/{id}
     * Supprimer un domaine
     */
    @DeleteMapping("/api/admin/domaines/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<Map<String, String>> supprimerDomaine(@PathVariable Long id) {
        if (!DomaineRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        try {
            DomaineService.supprimerDomaine(id);
            return ResponseEntity.ok(Map.of("message", "Domaine supprimé avec succès."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity
                    .status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("message", e.getMessage()));
        }
    }

    /**
     * GET /api/admin/domaines/search?q=terme
     * Rechercher les domaines par nom
     */
    @GetMapping("/api/admin/domaines/search")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<Domaine>> search(@RequestParam(name = "q") String searchTerm) {
        try {
            List<Domaine> domaines = DomaineService.search(searchTerm);
            return ResponseEntity.ok(domaines);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).build();
        }
    }
}