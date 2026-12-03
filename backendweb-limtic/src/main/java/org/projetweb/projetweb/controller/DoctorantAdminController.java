package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantAdminDto;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantRequest;
import org.projetweb.projetweb.service.DoctorantService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/doctorants")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class DoctorantAdminController {

    private final DoctorantService service;

    @GetMapping
    public List<DoctorantAdminDto> lister(@RequestParam(required = false) String q) {
        return service.lister(q);
    }

    @GetMapping("/{id}")
    public DoctorantAdminDto obtenir(@PathVariable Long id) {
        return service.obtenir(id);
    }

    @PostMapping
    public ResponseEntity<DoctorantAdminDto> creer(@Valid @RequestBody DoctorantRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creer(r));
    }

    @PutMapping("/{id}")
    public DoctorantAdminDto modifier(@PathVariable Long id, @Valid @RequestBody DoctorantRequest r) {
        return service.modifier(id, r);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}