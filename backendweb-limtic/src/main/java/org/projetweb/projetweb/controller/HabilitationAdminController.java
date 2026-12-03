package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.HabilitationDto;
import org.projetweb.projetweb.dto.MembreDtos.HabilitationRequest;
import org.projetweb.projetweb.service.HabilitationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/habilitations")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class HabilitationAdminController {

    private final HabilitationService service;

    @GetMapping
    public List<HabilitationDto> lister(@RequestParam(required = false) String q) {
        return service.lister(q);
    }

    @GetMapping("/{id}")
    public HabilitationDto obtenir(@PathVariable Long id) {
        return service.obtenir(id);
    }

    @PostMapping
    public ResponseEntity<HabilitationDto> creer(@Valid @RequestBody HabilitationRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creer(r));
    }

    @PutMapping("/{id}")
    public HabilitationDto modifier(@PathVariable Long id, @Valid @RequestBody HabilitationRequest r) {
        return service.modifier(id, r);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}