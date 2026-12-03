package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.service.ModeratorService.NewsService;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/moderateur/news")

public class ModeratorNewsController {

    private final NewsService newsService;
    private final ProprieteContenuService propriete;

    public ModeratorNewsController(NewsService newsService, ProprieteContenuService propriete) {
        this.newsService = newsService;
        this.propriete = propriete;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<News> create(@Valid @RequestBody NewsDto dto,
            @AuthenticationPrincipal Compte author) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(newsService.create(dto, author));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<News> update(@PathVariable Long id,
            @Valid @RequestBody NewsDto dto,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierActualite(id, acteur);
        return ResponseEntity.ok(newsService.update(id, dto));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
    public ResponseEntity<Map<String, String>> delete(@PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {
        propriete.verifierActualite(id, acteur);
        newsService.delete(id);

        Map<String, String> response = new HashMap<>();
        response.put("message", "L'actualité a été supprimée avec succès.");

        return ResponseEntity.ok(response);
    }

    /**
     * Liste publique : un visiteur (ou un simple utilisateur inscrit) ne voit que les actualités
     * publiées ; l'administration et les chercheurs voient aussi les brouillons.
     */
    @GetMapping
    public ResponseEntity<List<News>> getAll(@AuthenticationPrincipal Compte compte) {
        List<News> toutes = newsService.findAll();
        if (compte == null || compte.getRole() == Role.ROLE_UTILISATEUR) {
            return ResponseEntity.ok(toutes.stream().filter(News::isPublished).toList());
        }
        return ResponseEntity.ok(toutes);
    }
}