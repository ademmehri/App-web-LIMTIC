package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.DocumentDto.DocumentResponseDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AccesDocumentService;
import org.projetweb.projetweb.service.DocumentGestionService;
import org.projetweb.projetweb.service.DocumentGestionService.Metadonnees;
import org.projetweb.projetweb.service.DocumentProcessingService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Documents, partie 3 : correction des métadonnées (PUT), nouveau traitement, suppression et liste paginée
 * ({@code GET /api/documents?page=&taille=} ; sans {@code page}, la liste complète reste servie par
 * {@link DocumentController}).
 */
@RestController
@RequestMapping("/api/documents")
public class DocumentGestionController {

    private final DocumentGestionService gestion;
    private final DocumentProcessingService traitement;
    private final AccesDocumentService acces;

    public DocumentGestionController(DocumentGestionService gestion, DocumentProcessingService traitement,
                                     AccesDocumentService acces) {
        this.gestion = gestion;
        this.traitement = traitement;
        this.acces = acces;
    }

    public record PageDocumentsDto(List<DocumentResponseDto> elements, long total, int page, int taille) {}

    @GetMapping(params = "page")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    @Transactional(readOnly = true)
    public PageDocumentsDto page(@RequestParam int page, @RequestParam(defaultValue = "20") int taille,
                                 @AuthenticationPrincipal Compte acteur) {
        var p = gestion.page(acteur, page, taille);
        return new PageDocumentsDto(p.elements().stream().map(DocumentResponseDto::from).toList(), p.total(), p.page(), p.taille());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    @Transactional
    public DocumentResponseDto modifier(@PathVariable Long id, @Valid @RequestBody Metadonnees m,
                                        @AuthenticationPrincipal Compte acteur) {
        acces.verifier(id, acteur);
        return DocumentResponseDto.from(gestion.modifier(id, m));
    }

    /** Le traitement asynchrone démarre une fois le changement de statut validé. */
    @PostMapping("/{id}/retraiter")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<Map<String, String>> retraiter(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {
        acces.verifier(id, acteur);
        gestion.preparerRetraitement(id);
        traitement.traiterAsync(id);
        return ResponseEntity.accepted().body(Map.of("message", "Nouveau traitement lancé."));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        gestion.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}
