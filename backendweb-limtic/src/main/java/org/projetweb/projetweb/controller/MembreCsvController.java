package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.ImportRapportDto;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.service.MembreCsvService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/admin/csv")
@PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
@RequiredArgsConstructor
public class MembreCsvController {

    private final MembreCsvService service;

    /**
     * Export CSV. Le CIN n'est inclus que si avecCin=true (donnee sensible).
     * corps=A|B : filtre reserve aux chercheurs.
     */
    @GetMapping("/{categorie}/export")
    public ResponseEntity<byte[]> exporter(@PathVariable String categorie,
                                           @RequestParam(defaultValue = "false") boolean avecCin,
                                           @RequestParam(required = false) Corps corps) {
        String suffixe = corps == null ? "" : "_corps" + corps;
        return csv(service.exporter(categorie, avecCin, corps), "limtic_" + categorie + suffixe + ".csv");
    }

    /** Fichier vide avec les en-tetes attendus pour l'import. */
    @GetMapping("/{categorie}/modele")
    public ResponseEntity<byte[]> modele(@PathVariable String categorie) {
        return csv(service.modele(categorie), "modele_" + categorie + ".csv");
    }

    @PostMapping(value = "/{categorie}/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportRapportDto importer(@PathVariable String categorie,
                                     @RequestParam("fichier") MultipartFile fichier) throws IOException {
        if (fichier.isEmpty()) throw new IllegalArgumentException("Aucun fichier reçu.");
        return service.importer(categorie, fichier.getBytes());
    }

    private ResponseEntity<byte[]> csv(byte[] contenu, String nom) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(nom).build().toString())
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(contenu);
    }
}