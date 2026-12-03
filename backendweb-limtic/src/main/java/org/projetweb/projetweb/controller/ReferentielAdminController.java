package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.ConferenceDto;
import org.projetweb.projetweb.dto.PublicationDtos.JournalDto;
import org.projetweb.projetweb.dto.PublicationDtos.PageResponse;
import org.projetweb.projetweb.dto.ReferentielDtos.ConferenceRequest;
import org.projetweb.projetweb.dto.ReferentielDtos.ImportReport;
import org.projetweb.projetweb.dto.ReferentielDtos.JournalRequest;
import org.projetweb.projetweb.service.ReferentielAdminService;
import org.projetweb.projetweb.service.ReferentielImportService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

/**
 * Back-office des classements de revues et de conférences (H-02) : liste, création, modification,
 * suppression et import CSV (export Scimago pour les journaux, liste CORE pour les conférences).
 */
@RestController
@RequestMapping("/api/admin/referentiels")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ReferentielAdminController {

    private final ReferentielAdminService service;
    private final ReferentielImportService importService;

    // ─── Journaux ────────────────────────────────────────────────────────────

    @GetMapping("/journals")
    public PageResponse<JournalDto> journaux(@RequestParam(required = false) String q,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "20") int size) {
        return service.listerJournaux(q, page, size);
    }

    @PostMapping("/journals")
    public ResponseEntity<JournalDto> creerJournal(@Valid @RequestBody JournalRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creerJournal(request));
    }

    @PutMapping("/journals/{id:\\d+}")
    public JournalDto modifierJournal(@PathVariable Long id, @Valid @RequestBody JournalRequest request) {
        return service.modifierJournal(id, request);
    }

    @DeleteMapping("/journals/{id:\\d+}")
    public Map<String, String> supprimerJournal(@PathVariable Long id) {
        service.supprimerJournal(id);
        return Map.of("message", "Journal supprimé.");
    }

    /** POST multipart « fichier » : export Scimago (ou CSV maison : titre, issn, quartile, editeur, impact factor, snip). */
    @PostMapping(value = "/journals/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportReport importerJournaux(@RequestPart("fichier") MultipartFile fichier,
                                         @RequestParam(defaultValue = "Scimago") String source) {
        return importService.importerJournaux(fichier, source);
    }

    // ─── Conférences ─────────────────────────────────────────────────────────

    @GetMapping("/conferences")
    public PageResponse<ConferenceDto> conferences(@RequestParam(required = false) String q,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "20") int size) {
        return service.listerConferences(q, page, size);
    }

    @PostMapping("/conferences")
    public ResponseEntity<ConferenceDto> creerConference(@Valid @RequestBody ConferenceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.creerConference(request));
    }

    @PutMapping("/conferences/{id:\\d+}")
    public ConferenceDto modifierConference(@PathVariable Long id, @Valid @RequestBody ConferenceRequest request) {
        return service.modifierConference(id, request);
    }

    @DeleteMapping("/conferences/{id:\\d+}")
    public Map<String, String> supprimerConference(@PathVariable Long id) {
        service.supprimerConference(id);
        return Map.of("message", "Conférence supprimée.");
    }

    /** POST multipart « fichier » : liste CORE (ou CSV maison : titre, acronyme, rang, indexation). */
    @PostMapping(value = "/conferences/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportReport importerConferences(@RequestPart("fichier") MultipartFile fichier,
                                            @RequestParam(defaultValue = "CORE") String source) {
        return importService.importerConferences(fichier, source);
    }
}
