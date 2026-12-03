package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.service.PublicationExportService;
import org.projetweb.projetweb.service.PublicationService;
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
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/**
 * API des publications. Les anciens endpoints gardent leur chemin et leur forme de réponse
 * (tableaux) : les écrans Angular actuels continuent de fonctionner. Les identifiants sont
 * contraints à des chiffres ({id:\d+}) pour ne jamais entrer en conflit avec
 * /search, /mes-publications, /recherche...
 */
@RestController
@RequiredArgsConstructor
public class PublicationController {

    private final PublicationService publicationService;
    private final PublicationExportService exportService;

    // =========================================================================
    // ACCÈS PUBLIC (GET sans authentification) — uniquement les publications PUBLIEE,
    // sauf pour leur créateur, leurs auteurs et l'administrateur sur le détail et le PDF.
    // =========================================================================

    /** GET /api/publications — toutes les publications PUBLIEE (tableau, historique). */
    @GetMapping("/api/publications")
    public ResponseEntity<List<PublicationResponse>> listerPubliees() {
        return ResponseEntity.ok(publicationService.listerPubliees());
    }

    /**
     * GET /api/publications/search — recherche paginée (H-06).
     * Filtres : q, type, annee, anneeMin, anneeMax, auteurId (chercheur), doctorantId, axeId,
     * quartile, coreRank, indexation, estImpactee, journalId, conferenceId.
     * Tri : sort=annee|titre|type|auteur|date|quartile,asc|desc (défaut : annee,desc).
     */
    @GetMapping("/api/publications/search")
    public ResponseEntity<PageResponse<PublicationResponse>> rechercher(
            PublicationFiltre filtre,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort) {
        return ResponseEntity.ok(publicationService.rechercher(filtre, page, size, sort, false));
    }

    /**
     * GET /api/publications/export/bibtex — liste filtrée (mêmes filtres que /search, sans pagination),
     * publications PUBLIEE uniquement. Fichier .bib importable dans Zotero, JabRef, Mendeley...
     */
    @GetMapping("/api/publications/export/bibtex")
    public ResponseEntity<byte[]> exporterBibtex(PublicationFiltre filtre) {
        return fichier(exportService.bibtex(filtre, false),
                "application/x-bibtex; charset=UTF-8", "publications_limtic.bib", false);
    }

    /** GET /api/publications/export/csv — idem, au format CSV (« ; », UTF-8 avec BOM, ouvre bien sous Excel). */
    @GetMapping("/api/publications/export/csv")
    public ResponseEntity<byte[]> exporterCsv(PublicationFiltre filtre) {
        return fichier(exportService.csv(filtre, false),
                "text/csv; charset=UTF-8", "publications_limtic.csv", true);
    }

    /**
     * GET /api/publications/doublons?titre=&doi=&excludeId= — doublons probables pendant la saisie
     * (utilisateur authentifié ; ne renvoie que ce qu'il a le droit de voir).
     */
    @GetMapping("/api/publications/doublons")
    public ResponseEntity<List<DoublonDto>> doublons(@RequestParam(required = false) String titre,
                                                     @RequestParam(required = false) String doi,
                                                     @RequestParam(required = false) Long excludeId,
                                                     @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.rechercherDoublons(titre, doi, excludeId, compte));
    }

    /** GET /api/publications/recherche?motCle=xxx (tableau, historique). */
    @GetMapping("/api/publications/recherche")
    public ResponseEntity<List<PublicationResponse>> rechercherParMotCle(@RequestParam String motCle) {
        return ResponseEntity.ok(publicationService.rechercherParMotCle(motCle));
    }

    /** GET /api/publications/recherche/annee?annee=2024 (tableau, historique). */
    @GetMapping("/api/publications/recherche/annee")
    public ResponseEntity<List<PublicationResponse>> rechercherParAnnee(@RequestParam int annee) {
        return ResponseEntity.ok(publicationService.rechercherParAnnee(annee));
    }

    /** GET /api/publications/{id} */
    @GetMapping("/api/publications/{id:\\d+}")
    public ResponseEntity<PublicationResponse> consulter(@PathVariable Long id,
                                                         @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.trouverParId(id, compte));
    }

    /** GET /api/publications/{id}/pdf */
    @GetMapping("/api/publications/{id:\\d+}/pdf")
    public ResponseEntity<Resource> telechargerPdf(@PathVariable Long id,
                                                   @AuthenticationPrincipal Compte compte) {
        Path chemin = publicationService.obtenirCheminFichierPdf(id, compte);
        String nomFichier = publicationService.obtenirNomFichierPdf(id);
        try {
            Resource resource = new UrlResource(chemin.toUri());
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .header(HttpHeaders.CONTENT_DISPOSITION,
                            "attachment; filename=\"" + nomFichier.replace("\"", "") + "\"")
                    .body(resource);
        } catch (MalformedURLException e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    // =========================================================================
    // ESPACE UTILISATEUR AUTHENTIFIÉ
    // =========================================================================

    /**
     * POST /api/publications (multipart, historique) — soumet directement la publication.
     * Champs : titre, resume, doi, anneePublication, motsCles, fichierPdf (+ champs optionnels).
     */
    @PostMapping(value = "/api/publications", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PublicationResponse> soumettre(
            @Valid @ModelAttribute PublicationRequest request,
            @RequestPart(value = "fichierPdf", required = false) MultipartFile fichierPdf,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(publicationService.creer(request, fichierPdf, compte, false));
    }

    /**
     * POST /api/publications (JSON) — création complète (types, venues, auteurs, axes).
     * "brouillon": true l'enregistre en brouillon ; sinon elle est soumise après contrôle des
     * champs obligatoires. Le PDF s'ajoute ensuite via POST /api/publications/{id}/pdf.
     */
    @PostMapping(value = "/api/publications", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PublicationResponse> creerJson(
            @Valid @RequestBody PublicationRequest request,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(publicationService.creer(request, null, compte, true));
    }

    /** GET /api/publications/mes-publications — créées par moi ou dont je suis auteur. */
    @GetMapping("/api/publications/mes-publications")
    public ResponseEntity<List<PublicationResponse>> mesPublications(@AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.listerMesPublications(compte));
    }

    /** PUT /api/publications/{id} (multipart, historique) — repasse en validation. */
    @PutMapping(value = "/api/publications/{id:\\d+}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PublicationResponse> modifier(
            @PathVariable Long id,
            @Valid @ModelAttribute PublicationRequest request,
            @RequestPart(value = "fichierPdf", required = false) MultipartFile fichierPdf,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.modifier(id, request, fichierPdf, compte, false));
    }

    /** PUT /api/publications/{id} (JSON) — remplacement complet. */
    @PutMapping(value = "/api/publications/{id:\\d+}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PublicationResponse> modifierJson(
            @PathVariable Long id,
            @Valid @RequestBody PublicationRequest request,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.modifier(id, request, null, compte, true));
    }

    /** POST /api/publications/{id}/soumettre — brouillon -> soumis (champs obligatoires contrôlés). */
    @PostMapping("/api/publications/{id:\\d+}/soumettre")
    public ResponseEntity<PublicationResponse> soumettreBrouillon(@PathVariable Long id,
                                                                  @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.soumettre(id, compte));
    }

    /** POST /api/publications/{id}/pdf — ajoute ou remplace le PDF (statut inchangé). */
    @PostMapping(value = "/api/publications/{id:\\d+}/pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PublicationResponse> televerserPdf(
            @PathVariable Long id,
            @RequestPart("fichierPdf") MultipartFile fichierPdf,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.televerserPdf(id, fichierPdf, compte));
    }

    /** DELETE /api/publications/{id} — créateur ou administrateur. */
    @DeleteMapping("/api/publications/{id:\\d+}")
    public ResponseEntity<Map<String, String>> supprimer(@PathVariable Long id,
                                                         @AuthenticationPrincipal Compte compte) {
        publicationService.supprimer(id, compte);
        return ResponseEntity.ok(Map.of("message", "Publication supprimée avec succès."));
    }

    // =========================================================================
    // ESPACE ADMIN — /api/admin/publications
    // =========================================================================

    /** GET /api/admin/publications — toutes les publications, tous statuts (tableau, historique). */
    @GetMapping("/api/admin/publications")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<PublicationResponse>> listerToutes() {
        return ResponseEntity.ok(publicationService.listerToutes());
    }

    /** GET /api/admin/publications/search — recherche paginée, tous statuts (statut, statutValidation). */
    @GetMapping("/api/admin/publications/search")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<PageResponse<PublicationResponse>> rechercherAdmin(
            PublicationFiltre filtre,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort) {
        return ResponseEntity.ok(publicationService.rechercher(filtre, page, size, sort, true));
    }

    /** GET /api/admin/publications/export/bibtex — tous statuts (filtres statut / statutValidation honorés). */
    @GetMapping("/api/admin/publications/export/bibtex")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exporterBibtexAdmin(PublicationFiltre filtre) {
        return fichier(exportService.bibtex(filtre, true),
                "application/x-bibtex; charset=UTF-8", "publications_limtic_admin.bib", false);
    }

    /** GET /api/admin/publications/export/csv — tous statuts. */
    @GetMapping("/api/admin/publications/export/csv")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exporterCsvAdmin(PublicationFiltre filtre) {
        return fichier(exportService.csv(filtre, true),
                "text/csv; charset=UTF-8", "publications_limtic_admin.csv", true);
    }

    private ResponseEntity<byte[]> fichier(String contenu, String contentType, String nom, boolean bom) {
        byte[] octets = contenu.getBytes(StandardCharsets.UTF_8);
        if (bom) {
            byte[] avecBom = new byte[octets.length + 3];
            avecBom[0] = (byte) 0xEF;
            avecBom[1] = (byte) 0xBB;
            avecBom[2] = (byte) 0xBF;
            System.arraycopy(octets, 0, avecBom, 3, octets.length);
            octets = avecBom;
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + nom + "\"")
                .body(octets);
    }

    /** GET /api/admin/publications/statut?statut=EN_ATTENTE (historique). */
    @GetMapping("/api/admin/publications/statut")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<PublicationResponse>> listerParStatut(@RequestParam StatutPublication statut) {
        return ResponseEntity.ok(publicationService.listerParStatut(statut));
    }

    /**
     * PATCH /api/admin/publications/{id}/statut (historique) — body : {"statut": "...", "motif": "..."}.
     * Le motif est obligatoire pour REJETEE.
     */
    @PatchMapping("/api/admin/publications/{id:\\d+}/statut")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<PublicationResponse> changerStatut(@PathVariable Long id,
                                                             @Valid @RequestBody ChangerStatutRequest request,
                                                             @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.changerStatut(id, request, compte));
    }

    /** POST /api/admin/publications/{id}/valider — soumis -> validé (publié). */
    @PostMapping("/api/admin/publications/{id:\\d+}/valider")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<PublicationResponse> valider(@PathVariable Long id,
                                                       @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.valider(id, compte));
    }

    /** POST /api/admin/publications/{id}/rejeter — soumis -> brouillon, motif obligatoire. */
    @PostMapping("/api/admin/publications/{id:\\d+}/rejeter")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<PublicationResponse> rejeter(@PathVariable Long id,
                                                       @Valid @RequestBody RejetPublicationRequest request,
                                                       @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(publicationService.rejeter(id, request.motif(), compte));
    }

    /** DELETE /api/admin/publications/{id} */
    @DeleteMapping("/api/admin/publications/{id:\\d+}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> supprimerParAdmin(@PathVariable Long id) {
        publicationService.supprimerParAdmin(id);
        return ResponseEntity.ok(Map.of("message", "Publication supprimée avec succès par l'administrateur."));
    }
}
