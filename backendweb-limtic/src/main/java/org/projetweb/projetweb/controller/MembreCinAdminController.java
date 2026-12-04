package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.repository.CadreEquivalentRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.MasterienRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * Consultation du CIN en clair d'un doctorant, d'un mastérien ou d'un cadre (même modèle que
 * {@link ChercheurCinAdminController}) : les listes ne renvoient que le CIN masqué ; chaque consultation
 * est inscrite au journal d'audit. ROLE_DIRECTEUR hérite de ROLE_ADMIN (hiérarchie des rôles).
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class MembreCinAdminController {

    private final DoctorantRepository doctorants;
    private final MasterienRepository masteriens;
    private final CadreEquivalentRepository cadres;
    private final AuditService audit;

    @GetMapping("/api/admin/doctorants/{id}/cin")
    public Map<String, Object> doctorant(@PathVariable Long id) {
        var d = doctorants.findById(id).orElseThrow(() -> new ResourceNotFoundException("Doctorant", id));
        return reponse(TypeAudit.DOCTORANT, id, d.getPrenom(), d.getNom(), d.getCin());
    }

    @GetMapping("/api/admin/masteriens/{id}/cin")
    public Map<String, Object> masterien(@PathVariable Long id) {
        var m = masteriens.findById(id).orElseThrow(() -> new ResourceNotFoundException("Mastérien", id));
        return reponse(TypeAudit.MASTERIEN, id, m.getPrenom(), m.getNom(), m.getCin());
    }

    @GetMapping("/api/admin/cadres/{id}/cin")
    public Map<String, Object> cadre(@PathVariable Long id) {
        var c = cadres.findById(id).orElseThrow(() -> new ResourceNotFoundException("Cadre", id));
        return reponse(TypeAudit.CADRE, id, c.getPrenom(), c.getNom(), c.getCin());
    }

    private Map<String, Object> reponse(TypeAudit type, Long id, String prenom, String nom, String cin) {
        String libelle = ((prenom == null ? "" : prenom) + " " + (nom == null ? "" : nom)).trim();
        audit.enregistrer(EvenementAudit.de(ActionAudit.EXPORT, type, id, libelle.isEmpty() ? type.name() + " " + id : libelle)
                .motif("Consultation du CIN en clair"));
        Map<String, Object> body = new HashMap<>();
        body.put("id", id);
        body.put("cin", cin);
        return body;
    }
}
