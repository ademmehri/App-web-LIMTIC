package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantPublicDto;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantRequest;
import org.projetweb.projetweb.dto.MembreDtos.MasterienPublicDto;
import org.projetweb.projetweb.dto.MembreDtos.MasterienRequest;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ChercheurService;
import org.projetweb.projetweb.service.DoctorantService;
import org.projetweb.projetweb.service.MasterienService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chercheur")
@PreAuthorize("hasRole('MODERATEUR')")
@RequiredArgsConstructor
public class EncadrementChercheurController {

    private final ChercheurService chercheurService;
    private final DoctorantService doctorantService;
    private final MasterienService masterienService;

    // ─── Doctorants ────────────────────────────────────────────────────────

    @GetMapping("/mes-doctorants")
    public List<DoctorantPublicDto> mesDoctorants(@AuthenticationPrincipal Compte compte) {
        return doctorantService.listerPourChercheur(chercheurService.trouverParCompte(compte));
    }

    @PostMapping("/mes-doctorants")
    public ResponseEntity<DoctorantPublicDto> ajouterDoctorant(
            @AuthenticationPrincipal Compte compte, @Valid @RequestBody DoctorantRequest r) {
        Chercheur c = chercheurService.trouverParCompte(compte);
        return ResponseEntity.status(HttpStatus.CREATED).body(doctorantService.creerPourChercheur(c, r));
    }

    @PutMapping("/mes-doctorants/{id}")
    public DoctorantPublicDto modifierDoctorant(
            @AuthenticationPrincipal Compte compte, @PathVariable Long id,
            @Valid @RequestBody DoctorantRequest r) {
        Chercheur c = chercheurService.trouverParCompte(compte);
        return doctorantService.modifierPourChercheur(c, id, r);
    }

    // ─── Mastériens ────────────────────────────────────────────────────────

    @GetMapping("/mes-masteriens")
    public List<MasterienPublicDto> mesMasteriens(@AuthenticationPrincipal Compte compte) {
        return masterienService.listerPourChercheur(chercheurService.trouverParCompte(compte));
    }

    @PostMapping("/mes-masteriens")
    public ResponseEntity<MasterienPublicDto> ajouterMasterien(
            @AuthenticationPrincipal Compte compte, @Valid @RequestBody MasterienRequest r) {
        Chercheur c = chercheurService.trouverParCompte(compte);
        return ResponseEntity.status(HttpStatus.CREATED).body(masterienService.creerPourChercheur(c, r));
    }

    @PutMapping("/mes-masteriens/{id}")
    public MasterienPublicDto modifierMasterien(
            @AuthenticationPrincipal Compte compte, @PathVariable Long id,
            @Valid @RequestBody MasterienRequest r) {
        Chercheur c = chercheurService.trouverParCompte(compte);
        return masterienService.modifierPourChercheur(c, id, r);
    }
}