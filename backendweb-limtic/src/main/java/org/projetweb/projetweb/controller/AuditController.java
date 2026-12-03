package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuditEntryDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AuditService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/audit")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
public class AuditController {

    private final AuditService auditService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> lister(
            @AuthenticationPrincipal Compte caller,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String utilisateur,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String element,
            @RequestParam(required = false) String du,
            @RequestParam(required = false) String au,
            @RequestParam(defaultValue = "-date") String tri,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int taille) {
        return ResponseEntity.ok(auditService.rechercher(
                caller, q, action, type, utilisateur, role, element, du, au, tri, page, taille));
    }

    @GetMapping("/recent")
    public ResponseEntity<List<AuditEntryDto>> recent(
            @AuthenticationPrincipal Compte caller,
            @RequestParam(defaultValue = "5") int limite) {
        return ResponseEntity.ok(auditService.recent(caller, limite));
    }

    @GetMapping("/utilisateurs")
    public ResponseEntity<List<Map<String, String>>> utilisateurs() {
        return ResponseEntity.ok(auditService.listerUtilisateurs());
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(
            @AuthenticationPrincipal Compte caller,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String utilisateur,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String element,
            @RequestParam(required = false) String du,
            @RequestParam(required = false) String au,
            @RequestParam(defaultValue = "-date") String tri) {
        String csv = auditService.exportCsv(caller, q, action, type, utilisateur, role, element, du, au, tri);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"audit-limtic.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AuditEntryDto> detail(
            @AuthenticationPrincipal Compte caller,
            @PathVariable Long id) {
        return auditService.detail(caller, id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
