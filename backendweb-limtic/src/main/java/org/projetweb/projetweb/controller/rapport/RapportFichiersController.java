package org.projetweb.projetweb.controller.rapport;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.rapport.generation.*;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

/**
 * Génération du rapport, versions, téléchargements et aperçu (Y-20). Administrateur et directeur ; version
 * avec CIN : directeur seulement. Le contenu des fichiers s'obtient par un lien signé
 * ({@link TelechargementController}).
 */
@RestController
@RequestMapping("/api/report")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class RapportFichiersController {

    private final GenerationService generation;
    private final TelechargementService telechargements;
    private final ConstructeurDocument constructeur;
    private final GenerateurWord word;
    private final GenerateurPdf pdf;

    /** { formats: ["DOCX","PDF","XLSX","ZIP"], final, withCin } → { tacheId } (202). */
    @PostMapping("/{year:\\d{4}}/generate")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public TacheCree generer(@PathVariable int year, @Valid @RequestBody GenerationRequest r,
                             @AuthenticationPrincipal Compte compte) {
        return generation.lancer(year, r, compte);
    }

    @GetMapping("/tasks/{id}")
    public Tache tache(@PathVariable String id, @AuthenticationPrincipal Compte compte) {
        return generation.tache(id, compte);
    }

    @DeleteMapping("/tasks/{id}")
    public Tache annuler(@PathVariable String id, @AuthenticationPrincipal Compte compte) {
        return generation.annuler(id, compte);
    }

    @PostMapping("/tasks/{id}/files/{format}/retry")
    public Tache relancer(@PathVariable String id, @PathVariable String format, @AuthenticationPrincipal Compte compte) {
        return generation.relancer(id, format, compte);
    }

    /** Sans {@code detail} : format ReportVersion (Y-17) ; avec : ReportVersionDetail (fichiers, SHA-256, signé). */
    @GetMapping("/{year:\\d{4}}/versions")
    public List<?> versions(@PathVariable int year, @RequestParam(defaultValue = "false") boolean detail,
                            @AuthenticationPrincipal Compte compte) {
        return detail ? generation.versionsDetail(year, compte) : generation.versions(year, compte);
    }

    /** Lien signé valable 10 minutes ; 403 sans droit sur le fichier (version avec CIN : directeur). */
    @GetMapping("/files/{id}/download")
    public LienSigne lien(@PathVariable long id, @AuthenticationPrincipal Compte compte) {
        return telechargements.lien(id, compte);
    }

    @GetMapping("/files/{id}/downloads")
    public List<Telechargement> historique(@PathVariable long id, @AuthenticationPrincipal Compte compte) {
        return telechargements.historique(id, compte);
    }

    /** PDF signé par le directeur (multipart « fichier », PDF, 20 Mo au plus), version finale seulement. */
    @PostMapping(value = "/versions/{id}/signed", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public VersionDetail deposerSigne(@PathVariable long id, @RequestParam("fichier") MultipartFile fichier,
                                      @AuthenticationPrincipal Compte compte) {
        return generation.deposerSigne(id, fichier, compte);
    }

    @DeleteMapping("/versions/{id}/signed")
    public VersionDetail retirerSigne(@PathVariable long id, @AuthenticationPrincipal Compte compte) {
        return generation.retirerSigne(id, compte);
    }

    @PatchMapping("/versions/{id}/archive")
    public VersionDetail archiver(@PathVariable long id, @AuthenticationPrincipal Compte compte) {
        return generation.archiver(id, compte);
    }

    /** ReportPreviewData : lignes validées, CIN masqués ({@code cin=true} : directeur seulement). */
    @GetMapping("/{year:\\d{4}}/preview")
    public Map<String, Object> apercu(@PathVariable int year, @RequestParam(defaultValue = "false") boolean cin,
                                      @AuthenticationPrincipal Compte compte) {
        if (cin && !GenerationService.directeur(compte)) throw new AccessDeniedException("CIN en clair : directeur seulement.");
        return constructeur.apercu(year, cin, compte);
    }

    /** Aperçu PDF (provisoire, filigrane) produit par le même moteur que la génération. */
    @GetMapping("/{year:\\d{4}}/preview.pdf")
    public ResponseEntity<byte[]> apercuPdf(@PathVariable int year, @RequestParam(defaultValue = "false") boolean cin,
                                            @AuthenticationPrincipal Compte compte) {
        if (cin && !GenerationService.directeur(compte)) throw new AccessDeniedException("CIN en clair : directeur seulement.");
        DonneesDocument d = constructeur.construire(year, false, cin, compte);
        GenerateurPdf.Resultat r = pdf.generer(d, pdf.moteur().equals(GenerateurPdf.LIBREOFFICE) ? word.generer(d) : null);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename("LIMTIC_Apercu_" + year + ".pdf").build().toString())
                .header("X-Moteur-Pdf", r.moteur())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .contentType(MediaType.APPLICATION_PDF)
                .body(r.contenu());
    }
}
