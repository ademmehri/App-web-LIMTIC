package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.ChercheurDetailDto;
import org.projetweb.projetweb.dto.MembreDtos.ModificationMaFicheRequest;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ChercheurService;
import org.projetweb.projetweb.service.MembrePublicService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/chercheur")
@PreAuthorize("hasRole('MODERATEUR')")
@RequiredArgsConstructor
public class MaFicheController {

    private final ChercheurService chercheurService;
    private final MembrePublicService membrePublicService;

    @GetMapping("/ma-fiche")
    public ChercheurDetailDto maFiche(@AuthenticationPrincipal Compte compte) {
        Chercheur c = chercheurService.trouverParCompte(compte);
        return membrePublicService.detailChercheur(c.getId());
    }

    @PutMapping("/ma-fiche")
    public ResponseEntity<?> modifier(@AuthenticationPrincipal Compte compte,
                                      @Valid @RequestBody ModificationMaFicheRequest request) {
        try {
            Chercheur c = chercheurService.modifierMaFiche(compte, request);
            return ResponseEntity.ok(membrePublicService.detailChercheur(c.getId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}