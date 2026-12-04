
package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;

import org.projetweb.projetweb.dto.ModeratorDto.ConventionDto;
import org.projetweb.projetweb.dto.ModeratorDto.ConventionResponseDto;
import org.projetweb.projetweb.service.ModeratorService.ConventionService;

import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;

@RestController
@RequestMapping("/api/moderateur/conventions")
public class ModeratorConventionController {

    private final ConventionService conventionService;

    public ModeratorConventionController(ConventionService conventionService) {
        this.conventionService = conventionService;
    }

    // 1. Consulter toutes les conventions
    @GetMapping
    public ResponseEntity<List<ConventionResponseDto>> obtenirToutes() {
        return ResponseEntity.ok(conventionService.obtenirToutes());
    }

    // 2. Consulter une convention par ID
    @GetMapping("/{id}")
    public ResponseEntity<ConventionResponseDto> obtenirParId(
            @PathVariable Long id) {

        return ResponseEntity.ok(conventionService.obtenirParId(id));
    }

    // 3. Rechercher les conventions par année
    @GetMapping("/annee/{annee}")
    public ResponseEntity<List<ConventionResponseDto>> obtenirParAnnee(
            @PathVariable Integer annee) {

        return ResponseEntity.ok(conventionService.obtenirParAnnee(annee));
    }

    // 4. Créer une convention
    @PostMapping
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN', 'DIRECTEUR')")
    public ResponseEntity<ConventionResponseDto> creer(
            @Valid @RequestBody ConventionDto dto) {

        return ResponseEntity.ok(conventionService.creer(dto));
    }

    // 5. Modifier une convention
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN', 'DIRECTEUR')")
    public ResponseEntity<ConventionResponseDto> modifier(
            @PathVariable Long id,
            @Valid @RequestBody ConventionDto dto) {

        return ResponseEntity.ok(conventionService.modifier(id, dto));
    }

    // 6. Supprimer une convention
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN', 'DIRECTEUR')")
    public ResponseEntity<String> supprimer(@PathVariable Long id) {

        conventionService.supprimer(id);

        return ResponseEntity.ok("Convention supprimée avec succès.");
    }

    // 7. Ajouter ou remplacer le PDF
    @PostMapping(value = "/{id}/pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN', 'DIRECTEUR')")
    public ResponseEntity<ConventionResponseDto> ajouterPdf(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile fichier) {

        return ResponseEntity.ok(conventionService.ajouterPdf(id, fichier));
    }

    // 8. Télécharger le PDF
    @GetMapping("/{id}/pdf")
    public ResponseEntity<Resource> telechargerPdf(@PathVariable Long id) {

        try {
            Path chemin = conventionService.obtenirCheminPdf(id);
            Resource resource = new UrlResource(chemin.toUri());

            String nomFichier = resource.getFilename();

            ContentDisposition disposition = ContentDisposition.attachment()
                    .filename(nomFichier, StandardCharsets.UTF_8)
                    .build();

            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                    .body(resource);

        } catch (Exception e) {
            throw new RuntimeException("Impossible de télécharger le PDF.", e);
        }
    }

    // 9. Supprimer uniquement le PDF
    @DeleteMapping("/{id}/pdf")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN', 'DIRECTEUR')")
    public ResponseEntity<String> supprimerPdf(@PathVariable Long id) {

        conventionService.supprimerPdf(id);

        return ResponseEntity.ok("PDF supprimé avec succès.");
    }
}
