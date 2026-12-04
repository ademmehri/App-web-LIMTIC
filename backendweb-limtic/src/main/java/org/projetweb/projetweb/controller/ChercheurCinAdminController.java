package org.projetweb.projetweb.controller;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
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
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class ChercheurCinAdminController {

    private final ChercheurRepository chercheurRepository;
    private final AuditService audit;

    @GetMapping("/{id}/cin")
    public Map<String, Object> cin(@PathVariable Long id) {
        Chercheur c = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));
        Map<String, Object> body = new HashMap<>();
        body.put("id", id);
        body.put("cin", c.getCin());
        String nom = c.getCompte() == null ? "Chercheur " + id
                : (c.getCompte().getPrenom() + " " + c.getCompte().getNom()).trim();
        audit.enregistrer(EvenementAudit.de(ActionAudit.EXPORT, TypeAudit.CHERCHEUR, id, nom)
                .motif("Consultation du CIN en clair"));
        return body;
    }
}