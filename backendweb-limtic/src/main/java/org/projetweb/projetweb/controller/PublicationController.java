package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.service.IaService;
import org.projetweb.projetweb.service.PublicationService;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.MalformedURLException;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class PublicationController {

    private final PublicationService publicationService;
    private final ProprieteContenuService propriete;
    private final IaService iaService;
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(PublicationController.class);

    // =========================================================================
    // ACCÈS PUBLIC — /api/publications  (GET sans authentification)
    // SecurityConfig autorise déjà GET /api/publications/**
    // =========================================================================

    /**
     * GET /api/publications
     * Liste toutes les publications avec statut PUBLIEE (accès libre).
     */
    @GetMapping("/api/publications")
    public ResponseEntity<List<PublicationResponse>> listerPubliees() {
        return ResponseEntity.ok(publicationService.listerPubliees());
    }

    /**
     * GET /api/publications/{id}
     * Consulter le détail d'une publication publiée (accès libre).
     */
    @GetMapping("/api/publications/{id}")
    public ResponseEntity<PublicationResponse> consulter(@PathVariable Long id) {
        return ResponseEntity.ok(publicationService.trouverParId(id));
    }

    /**
     * GET /api/publications/recherche?motCle=xxx
     * Recherche par mot-clé dans le titre ou le résumé (accès libre).
     */
    @GetMapping("/api/publications/recherche")
    public ResponseEntity<List<PublicationResponse>> rechercherParMotCle(
            @RequestParam String motCle) {
        return ResponseEntity.ok(publicationService.rechercherParMotCle(motCle));
    }

    /**
     * GET /api/publications/recherche/annee?annee=2024
     * Recherche par année de publication (accès libre).
     */
    @GetMapping("/api/publications/recherche/annee")
    public ResponseEntity<List<PublicationResponse>> rechercherParAnnee(
            @RequestParam int annee) {
        return ResponseEntity.ok(publicationService.rechercherParAnnee(annee));
    }

    /**
     * GET /api/publications/{id}/pdf
     * Télécharger le fichier PDF d'une publication (accès libre).
     */
    @GetMapping("/api/publications/{id}/pdf")
    public ResponseEntity<Resource> telechargerPdf(@PathVariable Long id) {
        Path chemin = publicationService.obtenirCheminFichierPdf(id);
        String nomFichier = publicationService.obtenirNomFichierPdf(id);
        try {
            Resource resource = new UrlResource(chemin.toUri());
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .header(HttpHeaders.CONTENT_DISPOSITION,
                            "attachment; filename=\"" + nomFichier + "\"")
                    .body(resource);
        } catch (MalformedURLException e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    // =========================================================================
    // ESPACE UTILISATEUR AUTHENTIFIÉ — soumettre et gérer ses propres publications
    // =========================================================================

    /**
     * POST /api/publications
     * Soumettre une nouvelle publication (utilisateur authentifié).
     * Accepte multipart/form-data : champs du formulaire + fichier PDF optionnel.
     */
    @PostMapping(value = "/api/publications",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PublicationResponse> soumettre(
            @Valid @ModelAttribute PublicationRequest request,
            @RequestPart(value = "fichierPdf", required = false) MultipartFile fichierPdf,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(publicationService.creer(request, fichierPdf, compte));
    }

    /**
     * GET /api/publications/mes-publications
     * Lister ses propres publications.
     */
    @GetMapping("/api/publications/mes-publications")
    public ResponseEntity<List<PublicationResponse>> mesPublications(
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.listerParCompte(compte.getId()));
    }

    /**
     * PUT /api/publications/{id}
     * Modifier sa propre publication (repassera en EN_ATTENTE).
     */
    @PutMapping(value = "/api/publications/{id}",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PublicationResponse> modifier(
            @PathVariable Long id,
            @Valid @ModelAttribute PublicationRequest request,
            @RequestPart(value = "fichierPdf", required = false) MultipartFile fichierPdf,
            @AuthenticationPrincipal Compte compte) {
        propriete.verifierPublication(id, compte);
        return ResponseEntity.ok(
                publicationService.modifier(id, request, fichierPdf, compte));
    }

    /**
     * DELETE /api/publications/{id}
     * Supprimer sa propre publication.
     */
    @DeleteMapping("/api/publications/{id}")
    public ResponseEntity<Map<String, String>> supprimer(
            @PathVariable Long id,
            @AuthenticationPrincipal Compte compte) {
        propriete.verifierPublication(id, compte);
        publicationService.supprimer(id, compte);
        return ResponseEntity.ok(
                Map.of("message", "Publication supprimée avec succès."));
    }

    // =========================================================================
    // ESPACE ADMIN — /api/admin/publications
    // =========================================================================

    /**
     * GET /api/admin/publications
     * Lister toutes les publications (tous statuts).
     */
    @GetMapping("/api/admin/publications")
    @PreAuthorize("hasRole('ROLE_ADMIN')")
    public ResponseEntity<List<PublicationResponse>> listerToutes() {
        return ResponseEntity.ok(publicationService.listerToutes());
    }

    /**
     * GET /api/admin/publications/statut?statut=EN_ATTENTE
     * Filtrer par statut.
     */
    @GetMapping("/api/admin/publications/statut")
    @PreAuthorize("hasRole('ROLE_ADMIN')")
    public ResponseEntity<List<PublicationResponse>> listerParStatut(
            @RequestParam StatutPublication statut) {
        return ResponseEntity.ok(publicationService.listerParStatut(statut));
    }

    /**
     * PATCH /api/admin/publications/{id}/statut
     * Changer le statut d'une publication (PUBLIEE / REJETEE / EN_ATTENTE).
     */
    @PatchMapping("/api/admin/publications/{id}/statut")
    @PreAuthorize("hasRole('ROLE_ADMIN')")
    public ResponseEntity<PublicationResponse> changerStatut(
            @PathVariable Long id,
            @Valid @RequestBody ChangerStatutRequest request) {
        PublicationResponse response = publicationService.changerStatut(id, request);
        if (response.getStatut() == StatutPublication.PUBLIEE) {
            // Indexation dans pgvector (recommandations, recherche par le sens) ; sans Ollama, la validation reste acquise.
            try {
                iaService.indexerPublication(response.getId(), response.getTitre(), response.getResume());
            } catch (RuntimeException e) {
                log.warn("Publication {} validée mais non indexée : {}", id, e.getMessage());
            }
        }
        return ResponseEntity.ok(response);
    }

    /**
     * DELETE /api/admin/publications/{id}
     * Supprimer n'importe quelle publication (sans vérification de propriété).
     */
    @DeleteMapping("/api/admin/publications/{id}")
    @PreAuthorize("hasRole('ROLE_ADMIN')")
    public ResponseEntity<Map<String, String>> supprimerParAdmin(@PathVariable Long id) {
        publicationService.supprimerParAdmin(id);
        return ResponseEntity.ok(
                Map.of("message", "Publication supprimée avec succès par l'administrateur."));
    }
}