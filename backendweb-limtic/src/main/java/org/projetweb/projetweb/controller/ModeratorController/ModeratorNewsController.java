package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.service.ModeratorService.NewsService;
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

    public ModeratorNewsController(NewsService newsService) {
        this.newsService = newsService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR', 'MODERATEUR')")
    public ResponseEntity<News> create(@Valid @RequestBody NewsDto dto,
            @AuthenticationPrincipal Compte author) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(newsService.create(dto, author));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR', 'MODERATEUR')")
    public ResponseEntity<News> update(@PathVariable Long id,
            @Valid @RequestBody NewsDto dto,
            @AuthenticationPrincipal Compte caller) {
        return ResponseEntity.ok(newsService.update(id, dto, caller));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR', 'MODERATEUR')")
    public ResponseEntity<Map<String, String>> delete(@PathVariable Long id,
            @AuthenticationPrincipal Compte caller) {
        newsService.delete(id, caller);

        Map<String, String> response = new HashMap<>();
        response.put("message", "L'actualité a été supprimée avec succès.");

        return ResponseEntity.ok(response);
    }

    @GetMapping
    public ResponseEntity<List<News>> getAll() {
        return ResponseEntity.ok(newsService.findAll());
    }
}