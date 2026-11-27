
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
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

        return projectRepository.save(project);
    }

    @Transactional
    public Project update(Long id, ProjectDto dto) {
        Project project = projectRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Project not found"));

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
    public void delete(Long id) {
        projectRepository.deleteById(id);
    }

    public List<Project> findAll() {
        return projectRepository.findAll();
    }

    public List<Project> findFeatured() {
        return projectRepository.findByFeaturedTrue();
    }
}
