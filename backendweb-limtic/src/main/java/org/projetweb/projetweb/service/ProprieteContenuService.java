package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.EventRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

/**
 * Contrôle de propriété des contenus (Y-5) : un chercheur ne modifie ou ne supprime que ses
 * publications, actualités, projets et événements ; l'administrateur et le directeur peuvent tout.
 * Appelé par les contrôleurs avant l'action. Un identifiant inconnu n'est pas traité ici :
 * le service métier répond comme avant (introuvable).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProprieteContenuService {

    private final PublicationRepository publicationRepository;
    private final NewsRepository newsRepository;
    private final ProjectRepository projectRepository;
    private final EventRepository eventRepository;
    private final ChercheurRepository chercheurRepository;

    public static boolean estStaff(Compte compte) {
        return compte != null && compte.getRole() != null && compte.getRole().estStaff();
    }

    public void verifierPublication(Long id, Compte acteur) {
        publicationRepository.findById(id).ifPresent(p ->
                verifier(acteur, p.getCompte() == null ? null : p.getCompte().getId(), "publications"));
    }

    public void verifierActualite(Long id, Compte acteur) {
        newsRepository.findById(id).ifPresent(n ->
                verifier(acteur, n.getAuthor() == null ? null : n.getAuthor().getId(), "actualités"));
    }

    /** Modification d'un projet : son auteur, son coordinateur ou un chercheur de son équipe (D2). */
    public void verifierProjet(Long id, Compte acteur) {
        projectRepository.findById(id).ifPresent(p -> {
            if (acteur != null && !estStaff(acteur) && participe(p, acteur, true)) return;
            verifier(acteur, p.getAuteurId(), "projets");
        });
    }

    /** Suppression d'un projet : son auteur ou son coordinateur (un membre de l'équipe ne supprime pas). */
    public void verifierSuppressionProjet(Long id, Compte acteur) {
        projectRepository.findById(id).ifPresent(p -> {
            if (acteur != null && !estStaff(acteur) && participe(p, acteur, false)) return;
            verifier(acteur, p.getAuteurId(), "projets");
        });
    }

    /**
     * Renseigne {@code modifiable} pour l'espace membres et retire ce que le compte ne doit pas voir : un chercheur
     * voit les projets publiés et ceux qu'il peut modifier (auteur, coordinateur, membre de l'équipe), validés ou non.
     */
    public List<Project> projetsVisibles(List<Project> projets, Compte acteur) {
        boolean staff = estStaff(acteur);
        Long fiche = staff || acteur == null ? null
                : chercheurRepository.findByCompteId(acteur.getId()).map(c -> c.getId()).orElse(null);
        List<Project> visibles = new java.util.ArrayList<>();
        for (Project p : projets) {
            boolean modifiable = staff || (acteur != null && (Objects.equals(p.getAuteurId(), acteur.getId()) || dansLEquipe(p, fiche)));
            if (!modifiable && !p.estPublie()) continue;
            p.setModifiable(modifiable);
            visibles.add(p);
        }
        return visibles;
    }

    private static boolean dansLEquipe(Project p, Long fiche) {
        if (fiche == null) return false;
        return fiche.equals(p.getCoordinateurId()) || p.getMembres().stream()
                .anyMatch(m -> "CHERCHEUR".equals(m.getType()) && fiche.equals(m.getRefId()));
    }

    /** Le compte est le coordinateur du projet (ou, si {@code membres}, un chercheur de l'équipe). */
    private boolean participe(Project p, Compte acteur, boolean membres) {
        Long fiche = chercheurRepository.findByCompteId(acteur.getId()).map(c -> c.getId()).orElse(null);
        if (fiche == null) return false;
        if (fiche.equals(p.getCoordinateurId())) return true;
        return membres && p.getMembres().stream()
                .anyMatch(m -> "CHERCHEUR".equals(m.getType()) && fiche.equals(m.getRefId()));
    }

    public void verifierEvenement(Long id, Compte acteur) {
        eventRepository.findById(id).ifPresent(e ->
                verifier(acteur, e.getAuthor() == null ? null : e.getAuthor().getId(), "événements"));
    }

    /** Un contenu sans auteur connu (données antérieures) n'est modifiable que par le staff. */
    public void verifier(Compte acteur, Long auteurId, String contenus) {
        if (acteur == null) throw new AccessDeniedException("Authentification requise.");
        if (estStaff(acteur)) return;
        if (auteurId == null || !Objects.equals(auteurId, acteur.getId())) {
            throw new AccessDeniedException("Vous ne pouvez modifier ou supprimer que vos propres " + contenus + ".");
        }
    }
}
