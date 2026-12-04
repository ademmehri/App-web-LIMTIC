package org.projetweb.projetweb.controller.rapport;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.service.rapport.generation.TelechargementService;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Contenu d'un fichier du rapport par lien signé : accessible sans jeton (lien ouvert par le navigateur), la
 * signature HMAC porte le fichier, le compte et l'échéance (10 minutes). Voir {@link TelechargementService}.
 */
@RestController
@RequestMapping("/api/report/files")
@RequiredArgsConstructor
public class TelechargementController {

    private final TelechargementService telechargements;

    @GetMapping("/{id}/contenu")
    public ResponseEntity<Resource> contenu(@PathVariable long id, @RequestParam long u, @RequestParam long exp,
                                            @RequestParam String sig) {
        TelechargementService.Contenu c;
        try {
            c = telechargements.ouvrir(id, u, exp, sig);
        } catch (org.springframework.security.access.AccessDeniedException e) {
            // Requête anonyme par construction : un lien refusé est un 403, pas une demande de connexion (401).
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,
                    e.getMessage());
        }
        RapportGenere f = c.fichier();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.getNom()).build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("X-Content-SHA256", f.getSha256())
                .contentType(type(f.getFormat()))
                .contentLength(f.getTaille())
                .body(new FileSystemResource(c.chemin()));
    }

    static MediaType type(RapportGenere.Format f) {
        return switch (f) {
            case DOCX -> MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
            case XLSX -> MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            case PDF -> MediaType.APPLICATION_PDF;
            case ZIP -> MediaType.parseMediaType("application/zip");
        };
    }
}
