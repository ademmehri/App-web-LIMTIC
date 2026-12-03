package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.PageLegaleService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequiredArgsConstructor
public class PageLegaleController {

    private final PageLegaleService service;

    @GetMapping("/api/pages-legales/{code}")
    public ResponseEntity<Map<String, Object>> publique(@PathVariable String code) {
        return ResponseEntity.ok(service.lire(code, false));
    }

    @GetMapping("/api/admin/pages-legales/{code}")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> admin(@PathVariable String code) {
        return ResponseEntity.ok(service.lire(code, true));
    }

    @PutMapping("/api/admin/pages-legales/complements")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> complements(
            @RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(service.enregistrerComplements(body, compte));
    }

    @PutMapping("/api/admin/pages-legales/{code}")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> enregistrer(
            @PathVariable String code, @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(service.enregistrer(code, body, compte));
    }
}
