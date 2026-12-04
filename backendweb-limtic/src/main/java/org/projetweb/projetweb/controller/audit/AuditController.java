package org.projetweb.projetweb.controller.audit;

import org.projetweb.projetweb.dto.AuditDtos.AuditDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.audit.ConsultationAuditService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

/**
 * Journal d'audit (Y-7), en lecture seule : aucun PUT, PATCH ni DELETE. Administrateur et directeur
 * (la hiérarchie des rôles fait hériter le directeur de ROLE_ADMIN).
 */
@RestController
@RequestMapping("/api/admin/audit")
@PreAuthorize("hasRole('ADMIN')")
public class AuditController {

    private final ConsultationAuditService service;

    public AuditController(ConsultationAuditService service) {
        this.service = service;
    }

    /** GET /api/admin/audit?q=&action=&type=&utilisateur=&role=&element=&du=&au=&tri=-date&page=0&taille=25 */
    @GetMapping
    public AuditPage rechercher(@ModelAttribute AuditFiltre filtre,
                                @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "25") int taille,
                                @AuthenticationPrincipal Compte compte) {
        return service.rechercher(filtre, page, taille, compte);
    }

    @GetMapping("/{id:\\d+}")
    public AuditDetail detail(@PathVariable Long id, @AuthenticationPrincipal Compte compte) {
        return service.detail(id, compte);
    }

    @GetMapping("/utilisateurs")
    public List<AuditUtilisateur> utilisateurs() {
        return service.utilisateurs();
    }

    @GetMapping("/recent")
    public List<AuditEntree> recent(@RequestParam(defaultValue = "5") int limite,
                                    @AuthenticationPrincipal Compte compte) {
        return service.recentes(limite, compte);
    }

    /** Mêmes filtres que la liste, sans pagination ; text/csv. */
    @GetMapping("/export")
    public ResponseEntity<byte[]> exporter(@ModelAttribute AuditFiltre filtre, @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("journal_audit_" + LocalDate.now(ConsultationAuditService.TUNIS) + ".csv").build().toString())
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(service.exporter(filtre, compte));
    }
}
