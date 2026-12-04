package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ImportDtos.ImportDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.importation.ImportAssistantService;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;

/**
 * Assistant d'import du front (/admin/import, Y-13), au-dessus de l'import d'Iheb ({@code MembreCsvService}) :
 * modèle, vérification serveur, import en arrière-plan, suivi et annulation sous 24 h. Administration et direction.
 */
@RestController
@RequestMapping("/api/import")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class ImportController {

    private final ImportAssistantService service;

    /** Modèle CSV (en-têtes de l'assistant, une ligne d'exemple avec des données fictives). */
    @GetMapping("/{type}/modele")
    public ResponseEntity<byte[]> modele(@PathVariable String type) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("modele_import_" + type + ".csv").build().toString())
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(service.modele(type));
    }

    @PostMapping("/{type}/verification")
    public Verification verifier(@PathVariable String type, @Valid @RequestBody ImportRequest r,
                                 @AuthenticationPrincipal Compte compte) {
        return service.verifier(type, r, compte);
    }

    /** → { tacheId } (202) ; suivi par GET /api/import/taches/{id}. */
    @PostMapping("/{type}")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public TacheCree importer(@PathVariable String type, @Valid @RequestBody ImportRequest r,
                              @AuthenticationPrincipal Compte compte) {
        return service.lancer(type, r, compte);
    }

    @GetMapping("/taches/{id}")
    public Tache tache(@PathVariable String id) {
        return service.tache(id);
    }

    /** Annule un import (fiches créées supprimées), dans les 24 heures. */
    @DeleteMapping("/{importId:\\d+}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void annuler(@PathVariable long importId, @AuthenticationPrincipal Compte compte) {
        service.annuler(importId, compte);
    }
}
