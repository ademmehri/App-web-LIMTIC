package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ContactMessageRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

/**
 * Y-10 — Notifications : GET /api/admin/notifications
 * Y-11 — Statistiques   : GET /api/admin/statistiques
 */
@RestController
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
public class StatistiquesController {

    private final PublicationRepository publicationRepository;
    private final ChercheurRepository chercheurRepository;
    private final DoctorantRepository doctorantRepository;
    private final ContactMessageRepository contactMessageRepository;
    private final EventRepository eventRepository;

    // ── Y-10  Notifications ─────────────────────────────────────────────────
    @GetMapping("/api/admin/notifications")
    public ResponseEntity<Map<String, Object>> notifications() {
        long pubEnAttente = publicationRepository.findByStatut(Publication.StatutPublication.EN_ATTENTE).size();
        // propositions d'événements (front attend "propositionsEvenements" – pas encore un vrai workflow;
        // on retourne 0 jusqu'à ce que le modèle soit créé)
        long messagesNonLus = contactMessageRepository.findByLuOrderByDateReceptionDesc(false).size();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("publicationsEnAttente", pubEnAttente);
        body.put("propositionsEvenements", 0);
        body.put("messagesNonLus", messagesNonLus);
        return ResponseEntity.ok(body);
    }

    // ── Y-11  Statistiques ──────────────────────────────────────────────────
    @GetMapping({"/api/admin/statistiques", "/api/compte/moi/statistiques"})
    public ResponseEntity<Map<String, Object>> statistiques(
            @AuthenticationPrincipal Compte caller) {

        boolean isChercheur = caller != null && caller.getRole() == Role.ROLE_MODERATEUR;

        List<Publication> publications = isChercheur
                ? publicationRepository.findByCompteId(caller.getId())
                : publicationRepository.findAll();

        long pubValidees = publications.stream()
                .filter(p -> p.getStatut() == Publication.StatutPublication.PUBLIEE)
                .count();
        long pubEnAttente = publications.stream()
                .filter(p -> p.getStatut() == Publication.StatutPublication.EN_ATTENTE)
                .count();

        long chercheursActifs = chercheurRepository.findAll().stream()
                .filter(c -> c.getStatut() == StatutChercheur.ACTIF)
                .count();

        long doctorantsEnCours = doctorantRepository.findAll().stream()
                .filter(d -> d.getStatut() == StatutDoctorant.EN_COURS)
                .count();

        // Par année
        Map<Integer, long[]> parAnneeMap = new TreeMap<>();
        for (Publication p : publications) {
            int annee = p.getAnneePublication();
            parAnneeMap.computeIfAbsent(annee, k -> new long[1])[0]++;
        }
        List<Map<String, Object>> parAnnee = parAnneeMap.entrySet().stream()
                .sorted(Map.Entry.<Integer, long[]>comparingByKey().reversed())
                .limit(10)
                .map(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("annee", e.getKey());
                    m.put("REVUE", 0);
                    m.put("CONFERENCE", 0);
                    m.put("CHAPITRE", 0);
                    m.put("AUTRE", e.getValue()[0]);
                    return m;
                })
                .toList();

        // Par axe (placeholder — domaine non encore lié aux publications)
        List<Map<String, Object>> parAxe = List.of();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("publicationsValidees", pubValidees);
        body.put("publicationsEnAttente", pubEnAttente);
        body.put("chercheursActifs", chercheursActifs);
        body.put("doctorantsEnCours", doctorantsEnCours);
        body.put("parAnnee", parAnnee);
        body.put("parAxe", parAxe);
        return ResponseEntity.ok(body);
    }
}
