package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.service.ModeratorService.ProjectService;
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

    public ModeratorProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @PostMapping
    @PreAuthorize("hasRole('MODERATEUR')")
    public ResponseEntity<Project> create(@Valid @RequestBody ProjectDto dto) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(projectService.create(dto));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('MODERATEUR')")
    public ResponseEntity<Project> update(@PathVariable Long id,
            @Valid @RequestBody ProjectDto dto) {
        return ResponseEntity.ok(projectService.update(id, dto));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('MODERATEUR')")
    public ResponseEntity<Map<String, String>> delete(@PathVariable Long id) {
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