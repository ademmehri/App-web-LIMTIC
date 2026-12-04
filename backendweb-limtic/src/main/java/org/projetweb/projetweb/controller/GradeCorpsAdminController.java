package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.GradeCorpsRequest;
import org.projetweb.projetweb.model.GradeCorps;
import org.projetweb.projetweb.service.GradeCorpsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/grade-corps")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class GradeCorpsAdminController {

    private final GradeCorpsService service;

    @GetMapping
    public List<GradeCorps> lister() {
        return service.lister();
    }

    /** Cree le grade s'il n'existe pas, sinon change son corps. */
    @PutMapping
    public GradeCorps enregistrer(@Valid @RequestBody GradeCorpsRequest r) {
        return service.enregistrer(r.grade(), r.corps());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}