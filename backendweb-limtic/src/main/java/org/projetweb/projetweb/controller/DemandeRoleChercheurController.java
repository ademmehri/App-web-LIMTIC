package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.Demande;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.DepotDemande;
import org.projetweb.projetweb.dto.DemandeRoleDtos.DemandeRoleDtos.Refus;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.StatutDemandeRole;
import org.projetweb.projetweb.service.DemandeRoleChercheurService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Demande de rôle chercheur : le compte connecté la dépose et la suit (/api/compte/demande-chercheur) ;
 * l'administration et la direction la traitent (/api/admin/demandes-chercheur).
 */
@RestController
public class DemandeRoleChercheurController {

    private final DemandeRoleChercheurService service;

    public DemandeRoleChercheurController(DemandeRoleChercheurService service) {
        this.service = service;
    }

    @GetMapping("/api/compte/demande-chercheur")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Demande> maDemande(@AuthenticationPrincipal Compte compte) {
        return service.derniere(compte).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping("/api/compte/demande-chercheur")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Demande> deposer(@AuthenticationPrincipal Compte compte, @Valid @RequestBody DepotDemande r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.deposer(compte, r));
    }

    @DeleteMapping("/api/compte/demande-chercheur")
    @PreAuthorize("isAuthenticated()")
    public Demande annuler(@AuthenticationPrincipal Compte compte) {
        return service.annuler(compte);
    }

    @GetMapping("/api/admin/demandes-chercheur")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Demande> lister(@RequestParam(required = false) StatutDemandeRole statut) {
        return service.lister(statut);
    }

    @GetMapping("/api/admin/demandes-chercheur/en-attente")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Long> compter() {
        return Map.of("enAttente", service.enAttente());
    }

    @PostMapping("/api/admin/demandes-chercheur/{id}/accepter")
    @PreAuthorize("hasRole('ADMIN')")
    public Demande accepter(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {
        return service.accepter(id, acteur);
    }

    @PostMapping("/api/admin/demandes-chercheur/{id}/refuser")
    @PreAuthorize("hasRole('ADMIN')")
    public Demande refuser(@PathVariable Long id, @Valid @RequestBody Refus r, @AuthenticationPrincipal Compte acteur) {
        return service.refuser(id, r.motif(), acteur);
    }
}
