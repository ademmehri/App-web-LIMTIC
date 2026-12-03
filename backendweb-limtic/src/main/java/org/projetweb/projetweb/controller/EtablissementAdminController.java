package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.EtablissementRequest;
import org.projetweb.projetweb.model.Etablissement;
import org.projetweb.projetweb.service.EtablissementService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/etablissements")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class EtablissementAdminController {

    private final EtablissementService service;

    @GetMapping
    public List<Etablissement> lister() {
        return service.lister();
    }

    @GetMapping("/{id}")
    public Etablissement obtenir(@PathVariable Long id) {
        return service.obtenir(id);
    }

    @PostMapping
    public ResponseEntity<Etablissement> creer(@Valid @RequestBody EtablissementRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creer(r));
    }

    @PutMapping("/{id}")
    public Etablissement modifier(@PathVariable Long id, @Valid @RequestBody EtablissementRequest r) {
        return service.modifier(id, r);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}