package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.MasterSoutenuDto;
import org.projetweb.projetweb.dto.MembreDtos.MasterSoutenuRequest;
import org.projetweb.projetweb.service.MasterSoutenuService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/masters-soutenus")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class MasterSoutenuAdminController {

    private final MasterSoutenuService service;

    @GetMapping
    public List<MasterSoutenuDto> lister(@RequestParam(required = false) String q) {
        return service.lister(q);
    }

    @GetMapping("/{id}")
    public MasterSoutenuDto obtenir(@PathVariable Long id) {
        return service.obtenir(id);
    }

    @PostMapping
    public ResponseEntity<MasterSoutenuDto> creer(@Valid @RequestBody MasterSoutenuRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creer(r));
    }

    @PutMapping("/{id}")
    public MasterSoutenuDto modifier(@PathVariable Long id, @Valid @RequestBody MasterSoutenuRequest r) {
        return service.modifier(id, r);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}