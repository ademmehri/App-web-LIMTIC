package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.ConferenceDto;
import org.projetweb.projetweb.dto.PublicationDtos.JournalDto;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.service.ReglesIndexationService;
import org.projetweb.projetweb.service.VenueService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Référentiels des publications : autocomplétion des venues (H-02) et règles « impactée » (H-04). */
@RestController
@RequiredArgsConstructor
public class ReferentielPublicationController {

    private final VenueService venueService;
    private final ReglesIndexationService reglesIndexationService;

    /** GET /api/publications/referentiels/journals?q=... (utilisateur authentifié) */
    @GetMapping("/api/publications/referentiels/journals")
    public List<JournalDto> journaux(@RequestParam(defaultValue = "") String q) {
        return venueService.rechercherJournaux(q);
    }

    /** GET /api/publications/referentiels/conferences?q=... (utilisateur authentifié) */
    @GetMapping("/api/publications/referentiels/conferences")
    public List<ConferenceDto> conferences(@RequestParam(defaultValue = "") String q) {
        return venueService.rechercherConferences(q);
    }

    /** GET /api/admin/publications/regles-indexation — ex. {"WOS_JCR": true, "SCOPUS": false, ...} */
    @GetMapping("/api/admin/publications/regles-indexation")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<Indexation, Boolean> regles() {
        return reglesIndexationService.regles();
    }

    /** PUT /api/admin/publications/regles-indexation — met à jour les règles envoyées. */
    @PutMapping("/api/admin/publications/regles-indexation")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<Indexation, Boolean> mettreAJour(@RequestBody Map<Indexation, Boolean> regles) {
        return reglesIndexationService.mettreAJour(regles);
    }
}
