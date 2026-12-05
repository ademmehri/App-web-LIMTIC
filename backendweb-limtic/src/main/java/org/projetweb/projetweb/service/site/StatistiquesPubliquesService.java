package org.projetweb.projetweb.service.site;

import org.projetweb.projetweb.dto.SiteDtos.StatistiquesPubliquesDto;
import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.These;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.service.MembrePublicService;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.repository.TheseRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Set;

/**
 * Chiffres clés publics (GET /api/public/stats), calculés à partir des données enregistrées.
 * <ul>
 *   <li>chercheurs : fiches au statut ACTIF (statut vide = actif, comme la liste publique) ;</li>
 *   <li>doctorants : statut EN_COURS ;</li>
 *   <li>publications : statut PUBLIEE (validées) ;</li>
 *   <li>projets : tous les projets enregistrés ;</li>
 *   <li>thesesSoutenues : doctorants SOUTENU et thèses dont la soutenance est renseignée, sans doublon ;
 *       {@code null} si aucune n'est enregistrée (donnée non saisie plutôt que « 0 ») ;</li>
 *   <li>axes : axes de recherche ; {@code null} si aucun ;</li>
 *   <li>paysPartenaires : toujours {@code null} : aucune table n'enregistre le pays d'un partenaire
 *       (à calculer quand les projets auront leurs partenaires, B-4).</li>
 * </ul>
 */
@Service
@Transactional(readOnly = true)
public class StatistiquesPubliquesService {

    private final ChercheurRepository chercheurRepository;
    private final DoctorantRepository doctorantRepository;
    private final PublicationRepository publicationRepository;
    private final ProjectRepository projectRepository;
    private final TheseRepository theseRepository;
    private final DomaineRepository domaineRepository;

    public StatistiquesPubliquesService(ChercheurRepository chercheurRepository, DoctorantRepository doctorantRepository,
                                        PublicationRepository publicationRepository, ProjectRepository projectRepository,
                                        TheseRepository theseRepository, DomaineRepository domaineRepository) {
        this.chercheurRepository = chercheurRepository;
        this.doctorantRepository = doctorantRepository;
        this.publicationRepository = publicationRepository;
        this.projectRepository = projectRepository;
        this.theseRepository = theseRepository;
        this.domaineRepository = domaineRepository;
    }

    public StatistiquesPubliquesDto calculer() {
        // Compteurs publics : fiches validées seulement (BUG-18), comme les listes publiques.
        long chercheurs = chercheurRepository.findAll().stream()
                .filter(MembrePublicService::publique)
                .filter(c -> c.getStatut() == null || c.getStatut() == StatutChercheur.ACTIF)
                .count();

        long doctorants = 0;
        Set<String> soutenances = new HashSet<>();
        for (Doctorant d : doctorantRepository.findAll()) {
            if (!MembrePublicService.publique(d)) continue;
            if (d.getStatut() == StatutDoctorant.EN_COURS) doctorants++;
            if (d.getStatut() == StatutDoctorant.SOUTENU) soutenances.add("doctorant:" + d.getId());
        }
        for (These t : theseRepository.findAll()) {
            if (!MembrePublicService.publique(t)) continue;
            if (t.getDateSoutenance() == null && t.getAnneeSoutenance() == null) continue;
            soutenances.add(t.getDoctorant() != null ? "doctorant:" + t.getDoctorant().getId() : "these:" + t.getId());
        }

        long publications = publicationRepository.countByStatut(StatutPublication.PUBLIEE);
        long axes = domaineRepository.count();

        return new StatistiquesPubliquesDto(
                chercheurs, doctorants, publications, projectRepository.countPublies(),
                soutenances.isEmpty() ? null : (long) soutenances.size(),
                axes == 0 ? null : axes,
                null);
    }
}
