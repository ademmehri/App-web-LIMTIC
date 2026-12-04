package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ReportFilesService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/** Génération et téléchargement des fichiers du rapport. */
@RestController
@RequestMapping("/api/report")
@RequiredArgsConstructor
public class ReportFilesController {

    private static final String STAFF = "hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE')";
    private static final String TOUS = "hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE','MODERATEUR')";

    private final ReportFilesService service;

    @PostMapping("/{annee}/generate")
    @PreAuthorize(STAFF)
    public Map<String, Object> generer(@PathVariable int annee, @RequestBody Map<String, Object> body,
                                       @AuthenticationPrincipal Compte moi) {
        List<String> formats = body.get("formats") instanceof List<?> l ? l.stream().map(String::valueOf).toList() : List.of();
        return service.generer(annee, formats, Boolean.TRUE.equals(body.get("final")),
                Boolean.TRUE.equals(body.get("withCin")), moi);
    }

    @GetMapping("/{annee}/versions")
    @PreAuthorize(TOUS)
    public List<Map<String, Object>> versions(@PathVariable int annee,
                                              @RequestParam(defaultValue = "false") boolean detail,
                                              @AuthenticationPrincipal Compte moi) {
        return service.lister(annee, detail, moi);
    }

    @GetMapping("/tasks/{id}")
    @PreAuthorize(STAFF)
    public Map<String, Object> tache(@PathVariable String id) {
        return service.tache(id);
    }

    @DeleteMapping("/tasks/{id}")
    @PreAuthorize(STAFF)
    public Map<String, Object> annuler(@PathVariable String id) {
        return service.tache(id); // génération synchrone : déjà terminée
    }

    @PostMapping("/tasks/{id}/files/{format}/retry")
    @PreAuthorize(STAFF)
    public Map<String, Object> reessayer(@PathVariable String id, @PathVariable String format) {
        return service.tache(id);
    }

    @PatchMapping("/versions/{id}/archive")
    @PreAuthorize(STAFF)
    public Map<String, Object> archiver(@PathVariable Long id, @AuthenticationPrincipal Compte moi) {
        return service.archiver(id, moi);
    }

    @GetMapping("/files/{id}/download")
    @PreAuthorize(STAFF)
    public Map<String, Object> lien(@PathVariable Long id, @AuthenticationPrincipal Compte moi) {
        return service.lien(id, moi);
    }

    @GetMapping("/files/{id}/downloads")
    @PreAuthorize(STAFF)
    public List<Map<String, Object>> telechargements(@PathVariable Long id, @AuthenticationPrincipal Compte moi) {
        return service.historique(id, moi);
    }

    /** Lien signé : public (le jeton à usage limité dans le temps fait foi). */
    @GetMapping("/files/signed/{jeton}")
    public ResponseEntity<byte[]> telecharger(@PathVariable String jeton) {
        ReportFilesService.Contenu c = service.telecharger(jeton);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(c.nom(), StandardCharsets.UTF_8).build().toString())
                .contentType(MediaType.parseMediaType(c.type()))
                .body(c.octets());
    }
}
