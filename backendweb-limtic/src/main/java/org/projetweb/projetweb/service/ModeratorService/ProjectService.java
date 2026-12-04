
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;

    private final AuditService audit;

    public ProjectService(ProjectRepository projectRepository, AuditService audit) {
        this.projectRepository = projectRepository;
        this.audit = audit;
    }

    /** État journalisé d'un projet (champs du formulaire). */
    static java.util.Map<String, Object> etat(Project p) {
        return DonneesAudit.etat("title", p.getTitle(), "description", p.getDescription(), "startDate", p.getStartDate(),
                "endDate", p.getEndDate(), "featured", p.isFeatured(), "imageUrl", p.getImageUrl(),
                "technologies", p.getTechnologies(), "projectUrl", p.getProjectUrl(), "coordinator", p.getCoordinator(),
                "type", p.getType(), "funder", p.getFunder(), "researchAxis", p.getResearchAxis());
    }

    private void journal(ActionAudit action, Project p, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.PROJET, p.getId(), p.getTitle()).avant(avant).apres(apres));
    }

    @Transactional
    public Project create(ProjectDto dto, org.projetweb.projetweb.model.Compte auteur) {
        Project project = new Project();
        project.setAuteurId(auteur == null ? null : auteur.getId());

        project.setTitle(dto.getTitle());
        project.setDescription(dto.getDescription());
        project.setStartDate(dto.getStartDate());
        project.setEndDate(dto.getEndDate());
        project.setFeatured(dto.isFeatured());
        project.setImageUrl(dto.getImageUrl());
        project.setTechnologies(dto.getTechnologies());
        project.setProjectUrl(dto.getProjectUrl());

        // Nouveaux champs F17
        project.setCoordinator(dto.getCoordinator());
        project.setType(dto.getType());
        project.setFunder(dto.getFunder());
        project.setResearchAxis(dto.getResearchAxis());

        Project cree = projectRepository.save(project);
        journal(ActionAudit.CREATION, cree, null, etat(cree));
        return cree;
    }

    @Transactional
    public Project update(Long id, ProjectDto dto) {
        Project project = projectRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Project not found"));
        java.util.Map<String, Object> avant = etat(project);

        project.setTitle(dto.getTitle());
        project.setDescription(dto.getDescription());
        project.setStartDate(dto.getStartDate());
        project.setEndDate(dto.getEndDate());
        project.setFeatured(dto.isFeatured());
        project.setImageUrl(dto.getImageUrl());
        project.setTechnologies(dto.getTechnologies());
        project.setProjectUrl(dto.getProjectUrl());

        // Nouveaux champs F17
        project.setCoordinator(dto.getCoordinator());
        project.setType(dto.getType());
        project.setFunder(dto.getFunder());
        project.setResearchAxis(dto.getResearchAxis());

        Project modifie = projectRepository.save(project);
        journal(ActionAudit.MODIFICATION, modifie, avant, etat(modifie));
        return modifie;
    }

    @Transactional
    public void delete(Long id) {
        Project p = projectRepository.findById(id).orElse(null);
        projectRepository.deleteById(id);
        if (p != null) journal(ActionAudit.SUPPRESSION, p, etat(p), null);
    }

    public List<Project> findAll() {
        return projectRepository.findAll();
    }

    public List<Project> findFeatured() {
        return projectRepository.findByFeaturedTrue();
    }
}
