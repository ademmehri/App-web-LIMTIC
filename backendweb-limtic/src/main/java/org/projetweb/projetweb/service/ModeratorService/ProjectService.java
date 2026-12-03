
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;

    public ProjectService(ProjectRepository projectRepository) {
        this.projectRepository = projectRepository;
    }

    @Transactional
    public Project create(ProjectDto dto, Compte author) {
        Project project = new Project();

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
        if (author != null) {
            project.setAuteurId(author.getId());
        }

        return projectRepository.save(project);
    }

    @Transactional
    public Project update(Long id, ProjectDto dto, Compte caller) {
        Project project = projectRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Project not found"));
        verifierPropriete(project, caller);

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

        return projectRepository.save(project);
    }

    @Transactional
    public void delete(Long id, Compte caller) {
        Project project = projectRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Project not found"));
        verifierPropriete(project, caller);
        projectRepository.deleteById(id);
    }

    private void verifierPropriete(Project project, Compte caller) {
        if (AdminAccess.isAdminOrDirecteur(caller)) return;
        if (caller == null || project.getAuteurId() == null || !project.getAuteurId().equals(caller.getId())) {
            throw new AccessDeniedException("Vous ne pouvez modifier ou supprimer que vos propres projets.");
        }
    }

    public List<Project> findAll() {
        return projectRepository.findAll();
    }

    public List<Project> findFeatured() {
        return projectRepository.findByFeaturedTrue();
    }
}
