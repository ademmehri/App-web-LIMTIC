
package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;

import org.projetweb.projetweb.dto.DocumentDto.DocumentPageResponseDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AccesDocumentService;
import org.projetweb.projetweb.service.DocumentExtractionService;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/documents")
@RequiredArgsConstructor
public class DocumentPageController {

    private final DocumentExtractionService extractionService;
    private final AccesDocumentService acces;

    @GetMapping("/{id}/pages")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<List<DocumentPageResponseDto>> obtenirPages(
            @PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        // Texte extrait avant publication : l'administration, la direction et le chercheur qui l'a téléversé.
        acces.verifier(id, acteur);
        return ResponseEntity.ok(
            extractionService.trouverPages(id, true)
        );
    }
}
