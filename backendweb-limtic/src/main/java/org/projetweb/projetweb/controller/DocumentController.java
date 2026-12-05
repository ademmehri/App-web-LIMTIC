
package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;

import org.projetweb.projetweb.dto.DocumentDto.DocumentResponseDto;
import org.projetweb.projetweb.dto.DocumentDto.DocumentHistoriqueResponseDto;
import org.projetweb.projetweb.dto.DocumentDto.DocumentReferenceDto;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentReferenceRepository;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.service.AccesDocumentService;
import org.projetweb.projetweb.service.DocumentService;
import org.projetweb.projetweb.service.DocumentProcessingService;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;

import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/documents")
@RequiredArgsConstructor
public class DocumentController {

    private final DocumentService documentService;
    private final DocumentProcessingService processingService;
    private final DocumentReferenceRepository referenceRepository;
    private final AccesDocumentService acces;

    // =====================================================
    // 1. TELEVERSEMENT D'UN DOCUMENT PDF
    // =====================================================

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<DocumentResponseDto> televerser(
            @RequestParam("fichier") MultipartFile fichier,
            @AuthenticationPrincipal Compte deposant) {

        // Le déposant vient du compte connecté, jamais de la requête.
        Document document = documentService.televerser(fichier, deposant == null ? null : deposant.getId());

        processingService.traiterAsync(document.getId());

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(DocumentResponseDto.from(document));
    }

    // =====================================================
    // 2. CONSULTER TOUS LES DOCUMENTS
    // =====================================================

    @GetMapping
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<DocumentResponseDto>> consulterTous(@AuthenticationPrincipal Compte acteur) {

        // Staff : tous les documents ; chercheur : ceux qu'il a téléversés.
        List<DocumentResponseDto> documents = acces.liste(acteur)
                .stream()
                .map(DocumentResponseDto::from)
                .toList();

        return ResponseEntity.ok(documents);
    }

    // =====================================================
    // 3. CONSULTER UN DOCUMENT PAR ID
    // =====================================================

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<DocumentResponseDto> consulter(
            @PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        Document document = acces.verifier(id, acteur);

        return ResponseEntity.ok(DocumentResponseDto.from(document));
    }

    // =====================================================
    // 4. CONSULTER L'HISTORIQUE
    // =====================================================

    @GetMapping("/{id}/historique")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<DocumentHistoriqueResponseDto>> consulterHistorique(@PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {

        Document document = acces.verifier(id, acteur);

        List<DocumentHistoriqueResponseDto> historique = document.getHistorique()
                .stream()
                .map(DocumentHistoriqueResponseDto::from)
                .toList();

        return ResponseEntity.ok(historique);
    }

    // =====================================================
    // 5. TELECHARGER LE PDF
    // =====================================================

    @GetMapping("/{id}/download")
    @Transactional(readOnly = true)
    public ResponseEntity<Resource> telecharger(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        Document document = documentService.trouverDocument(id);

        // Hors document public : l'administration, la direction et le chercheur qui l'a téléversé.
        boolean gestionnaire = AccesDocumentService.peutGerer(document, acteur);

        boolean documentPublic = document.getStatut() == Document.StatutDocument.PUBLIE
                && document.getVisibilite() == Document.VisibiliteDocument.PUBLIC
                && (document.getDateFinEmbargo() == null
                        || !document.getDateFinEmbargo().isAfter(LocalDateTime.now()));

        if (!documentPublic && !gestionnaire) {
            // 404 plutôt que 403 : on ne confirme pas l'existence d'un document non public.
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Document introuvable.");
        }

        if (document.getFichiers() == null
                || document.getFichiers().isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Aucun fichier associé à ce document.");
        }

        var fichier = document.getFichiers().get(0);

        Path chemin = Paths.get(fichier.getCheminFichier())
                .toAbsolutePath()
                .normalize();

        if (!Files.exists(chemin)
                || !Files.isRegularFile(chemin)
                || !Files.isReadable(chemin)) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Le fichier PDF est introuvable sur le serveur.");
        }

        Resource resource = new FileSystemResource(chemin);

        try {
            ContentDisposition disposition = ContentDisposition.attachment()
                    .filename(
                            fichier.getNomOriginal(),
                            StandardCharsets.UTF_8)
                    .build();

            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .contentLength(Files.size(chemin))
                    .header(
                            HttpHeaders.CONTENT_DISPOSITION,
                            disposition.toString())
                    .body(resource);

        } catch (IOException e) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Impossible de lire le fichier PDF.");
        }
    }

    // =====================================================
    // 6. PUBLIER UN DOCUMENT
    // =====================================================

    @PutMapping("/{id}/publier")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<String> publier(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        acces.verifier(id, acteur);

        documentService.publier(id);

        return ResponseEntity.ok(
                "Document vérifié et publié avec succès.");
    }

    // =====================================================
    // 7. RETIRER UN DOCUMENT
    // =====================================================

    @PutMapping("/{id}/retirer")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<String> retirer(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        acces.verifier(id, acteur);

        documentService.retirer(id);

        return ResponseEntity.ok(
                "Document retiré avec succès.");
    }

    // =====================================================
    // 8. MODIFIER LA VISIBILITE ET L'EMBARGO (B-07)
    // =====================================================

    public record VisibiliteRequest(
            Document.VisibiliteDocument visibilite,
            LocalDateTime dateFinEmbargo) {
    }

    @PutMapping("/{id}/visibilite")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<String> modifierVisibilite(
            @PathVariable Long id,
            @RequestBody VisibiliteRequest request,
            @AuthenticationPrincipal Compte acteur) {

        acces.verifier(id, acteur);

        if (request.visibilite() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La visibilité est obligatoire.");
        }

        documentService.modifierVisibilite(
                id,
                request.visibilite(),
                request.dateFinEmbargo());

        return ResponseEntity.ok(
                "Visibilité et embargo modifiés avec succès.");
    }

    // =====================================================
    // 9. CONSULTER LES REFERENCES
    // =====================================================

    @GetMapping("/{id}/references")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<DocumentReferenceDto>> references(
            @PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        acces.verifier(id, acteur);

        return ResponseEntity.ok(
                referenceRepository
                        .findByDocumentIdOrderByOrdreReferenceAsc(id)
                        .stream()
                        .map(DocumentReferenceDto::from)
                        .toList());
    }

    // =====================================================
    // 10. RATTACHER UNE PUBLICATION
    // =====================================================

    @PutMapping("/{id}/publication/{publicationId}")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<String> rattacherPublication(
            @PathVariable Long id,
            @PathVariable Long publicationId,
            @AuthenticationPrincipal Compte acteur) {

        acces.verifier(id, acteur);

        documentService.rattacherPublication(id, publicationId);

        return ResponseEntity.ok(
                "Publication rattachée au document.");
    }

    // =====================================================
    // 11. DETACHER UNE PUBLICATION
    // =====================================================

    @DeleteMapping("/{id}/publication")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<String> detacherPublication(
            @PathVariable Long id, @AuthenticationPrincipal Compte acteur) {

        acces.verifier(id, acteur);

        documentService.detacherPublication(id);

        return ResponseEntity.ok(
                "Publication détachée du document.");
    }
}
