package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ModeratorService.ProjectService;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/moderateur/projects")
public class ModeratorProjectController {

    private final ProjectService projectService;
    private final ProprieteContenuService propriete;

    public ModeratorProjectController(ProjectService projectService, ProprieteContenuService propriete) {
        this.projectService = projectService;
        this.propriete = propriete;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Project> create(@Valid @RequestBody ProjectDto dto,
            @AuthenticationPrincipal Compte auteur) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(projectService.create(dto, auteur));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Project> update(@PathVariable Long id,
            @Valid @RequestBody ProjectDto dto,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierProjet(id, acteur);
        return ResponseEntity.ok(projectService.update(id, dto));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Map<String, String>> delete(@PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierSuppressionProjet(id, acteur);
        projectService.delete(id);

        Map<String, String> response = new HashMap<>();
        response.put("message", "Le projet a été supprimé avec succès.");
        response.put("status", "success");

        return ResponseEntity.ok(response);
    }

    @GetMapping
    public ResponseEntity<List<Project>> getAll() {
        return ResponseEntity.ok(projectService.findAll());
    }

    @GetMapping("/featured")
    public ResponseEntity<List<Project>> getFeatured() {
        return ResponseEntity.ok(projectService.findFeatured());
    }
}