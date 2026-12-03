package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/chercheurs")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class ChercheurCinAdminController {

    private final ChercheurRepository chercheurRepository;

    @GetMapping("/{id}/cin")
    public Map<String, Object> cin(@PathVariable Long id) {
        Chercheur c = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));
        Map<String, Object> body = new HashMap<>();
        body.put("id", id);
        body.put("cin", c.getCin());
        return body;
    }
}