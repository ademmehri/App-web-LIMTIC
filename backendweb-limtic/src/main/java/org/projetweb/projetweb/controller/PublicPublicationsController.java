package org.projetweb.projetweb.controller;

import org.projetweb.projetweb.dto.PublicationDtos.PublicationResponse;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.service.MembrePublicService;
import org.projetweb.projetweb.service.PublicationService;
import org.projetweb.projetweb.service.PublicationService.FiltrePublications;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Publications validées d'un membre ou d'un axe (BUG-17) : onglet « Publications » des pages chercheur et
 * doctorant, publications de la page d'un axe. Mêmes filtres que {@code GET /api/publications}. Une fiche non
 * validée n'existe pas pour le public (404, comme la fiche elle-même).
 */
@RestController
@RequestMapping("/api/public")
@Transactional(readOnly = true)
public class PublicPublicationsController {

    private final PublicationService publications;
    private final ChercheurRepository chercheurs;
    private final DoctorantRepository doctorants;
    private final DomaineRepository domaines;

    public PublicPublicationsController(PublicationService publications, ChercheurRepository chercheurs,
                                        DoctorantRepository doctorants, DomaineRepository domaines) {
        this.publications = publications;
        this.chercheurs = chercheurs;
        this.doctorants = doctorants;
        this.domaines = domaines;
    }

    @GetMapping("/chercheurs/{id}/publications")
    public List<PublicationResponse> duChercheur(@PathVariable Long id,
                                                 @RequestParam(required = false) String type,
                                                 @RequestParam(required = false) Integer annee,
                                                 @RequestParam(required = false) String q,
                                                 @AuthenticationPrincipal Compte lecteur) {
        chercheurs.findById(id).filter(MembrePublicService::publique)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur introuvable."));
        return publications.publiquesDuChercheur(id, lecteur, filtre(type, annee, null, q));
    }

    @GetMapping("/doctorants/{id}/publications")
    public List<PublicationResponse> duDoctorant(@PathVariable Long id,
                                                 @RequestParam(required = false) String type,
                                                 @RequestParam(required = false) Integer annee,
                                                 @RequestParam(required = false) String q,
                                                 @AuthenticationPrincipal Compte lecteur) {
        doctorants.findById(id).filter(MembrePublicService::publique)
                .orElseThrow(() -> new ResourceNotFoundException("Doctorant introuvable."));
        return publications.publiquesDuDoctorant(id, lecteur, filtre(type, annee, null, q));
    }

    @GetMapping("/axes/{id}/publications")
    public List<PublicationResponse> deLAxe(@PathVariable Long id,
                                            @RequestParam(required = false) String type,
                                            @RequestParam(required = false) Integer annee,
                                            @RequestParam(required = false) String indexation,
                                            @RequestParam(required = false) String q,
                                            @AuthenticationPrincipal Compte lecteur) {
        if (!domaines.existsById(id)) throw new ResourceNotFoundException("Axe introuvable.");
        return publications.publiquesDeLAxe(id, lecteur, filtre(type, annee, indexation, q));
    }

    private static FiltrePublications filtre(String type, Integer annee, String indexation, String q) {
        return new FiltrePublications(type, annee, null, null, null, indexation, q);
    }
}
