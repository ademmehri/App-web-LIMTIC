package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ContactMessageRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

/**
 * Y-9 — Recherche globale (Ctrl+K) : GET /api/admin/recherche?q=...&limite=5
 */
@RestController
@RequestMapping("/api/admin/recherche")
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
public class RechercheAdminController {

    private final ChercheurRepository chercheurRepository;
    private final PublicationRepository publicationRepository;
    private final EventRepository eventRepository;

    @GetMapping
    public ResponseEntity<Map<String, Object>> rechercher(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "5") int limite) {

        if (q.isBlank()) {
            return ResponseEntity.ok(Map.of(
                    "membres", List.of(),
                    "publications", List.of(),
                    "evenements", List.of()));
        }

        int lim = Math.min(20, Math.max(1, limite));
        String lower = q.toLowerCase(Locale.ROOT);

        // Membres
        List<Map<String, Object>> membres = chercheurRepository.search(q).stream()
                .limit(lim)
                .map(c -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", c.getId());
                    m.put("type", "CHERCHEUR");
                    String nom = c.getCompte() != null
                            ? (c.getCompte().getPrenom() + " " + c.getCompte().getNom()).trim()
                            : "Chercheur #" + c.getId();
                    m.put("libelle", nom);
                    m.put("detail", c.getInstitution() != null ? c.getInstitution() : "");
                    return m;
                })
                .toList();

        // Publications
        List<Map<String, Object>> publications = publicationRepository.findAll().stream()
                .filter(p -> p.getTitre() != null
                        && p.getTitre().toLowerCase(Locale.ROOT).contains(lower))
                .limit(lim)
                .map(p -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", p.getId());
                    m.put("libelle", p.getTitre());
                    String auteur = p.getCompte() != null
                            ? (p.getCompte().getPrenom() + " " + p.getCompte().getNom()).trim()
                            : "";
                    m.put("detail", p.getAnneePublication() + (auteur.isBlank() ? "" : " · " + auteur));
                    return m;
                })
                .toList();

        // Événements
        List<Map<String, Object>> evenements = eventRepository.findAll().stream()
                .filter(e -> e.getTitle() != null
                        && e.getTitle().toLowerCase(Locale.ROOT).contains(lower))
                .limit(lim)
                .map(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", e.getId());
                    m.put("libelle", e.getTitle());
                    String date = e.getStartDate() != null ? e.getStartDate().toLocalDate().toString() : "";
                    m.put("detail", date);
                    return m;
                })
                .toList();

        return ResponseEntity.ok(Map.of(
                "membres", membres,
                "publications", publications,
                "evenements", evenements));
    }
}
