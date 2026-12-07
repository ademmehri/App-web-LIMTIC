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
        return ResponseEntity.ok(projectService.update(id, dto, acteur));
    }

    /** Image du projet (multipart, champ « image ») : l'auteur du projet ou l'administration. */
    @PostMapping(value = "/{id}/image", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Project> image(@PathVariable Long id,
            @RequestParam("image") org.springframework.web.multipart.MultipartFile image,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierProjet(id, acteur);
        return ResponseEntity.ok(projectService.enregistrerImage(id, image));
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

    /** Espace membres : tous les projets pour le staff ; pour un chercheur, les publiés et les siens. */
    @GetMapping("/gestion")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public List<Project> gestion(@AuthenticationPrincipal Compte acteur) {
        return propriete.projetsVisibles(projectService.findAllGestion(), acteur);
    }

    /** Fiche d'un projet dans l'espace membres (un projet non validé n'est visible que de ceux qui peuvent le modifier). */
    @GetMapping("/{id:\\d+}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public Project detail(@PathVariable Long id, @AuthenticationPrincipal Compte acteur) {
        List<Project> visible = propriete.projetsVisibles(List.of(projectService.trouver(id)), acteur);
        if (visible.isEmpty()) throw new org.projetweb.projetweb.exception.ResourceNotFoundException("Projet introuvable : " + id + ".");
        return visible.get(0);
    }

    /** Validation par l'administration (ou la direction) : le projet est publié sur le site. */
    @PostMapping("/{id}/valider")
    @PreAuthorize("hasRole('ADMIN')")
    public Project valider(@PathVariable Long id) {
        return projectService.valider(id);
    }

    /** Rejet avec motif : le projet repasse en brouillon, son auteur le corrige puis l'enregistre pour le soumettre à nouveau. */
    @PostMapping("/{id}/rejeter")
    @PreAuthorize("hasRole('ADMIN')")
    public Project rejeter(@PathVariable Long id, @RequestBody(required = false) Map<String, String> corps) {
        return projectService.rejeter(id, corps == null ? null : corps.get("motif"));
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