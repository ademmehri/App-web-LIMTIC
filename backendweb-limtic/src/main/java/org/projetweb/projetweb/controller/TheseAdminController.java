package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.TheseDto;
import org.projetweb.projetweb.dto.MembreDtos.TheseRequest;
import org.projetweb.projetweb.service.TheseService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/theses")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class TheseAdminController {

    private final TheseService service;

    @GetMapping
    public List<TheseDto> lister(@RequestParam(required = false) String q) {
        return service.lister(q);
    }

    @GetMapping("/{id}")
    public TheseDto obtenir(@PathVariable Long id) {
        return service.obtenir(id);
    }

    @PostMapping
    public ResponseEntity<TheseDto> creer(@Valid @RequestBody TheseRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creer(r));
    }

    @PutMapping("/{id}")
    public TheseDto modifier(@PathVariable Long id, @Valid @RequestBody TheseRequest r) {
        return service.modifier(id, r);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}