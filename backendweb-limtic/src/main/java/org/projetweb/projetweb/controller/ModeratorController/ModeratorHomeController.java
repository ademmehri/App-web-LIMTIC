package org.projetweb.projetweb.controller.ModeratorController;

import jakarta.validation.Valid;
import org.projetweb.projetweb.dto.ModeratorDto.HomeContentDto;
import org.projetweb.projetweb.model.ModeratorModel.HomeContent;
import org.projetweb.projetweb.service.ModeratorService.HomeContentService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/moderateur/home")

public class ModeratorHomeController {

    private final HomeContentService homeContentService;

    public ModeratorHomeController(HomeContentService homeContentService) {
        this.homeContentService = homeContentService;
    }

    @PostMapping("/content")
    @PreAuthorize("hasRole('ADMIN')") // administrateur et directeur (hiérarchie des rôles)
    public ResponseEntity<HomeContent> saveContent(@Valid @RequestBody HomeContentDto dto) {
        return ResponseEntity.ok(homeContentService.save(dto));
    }

    @DeleteMapping("/content/{id}")
    @PreAuthorize("hasRole('ADMIN')") // administrateur et directeur (hiérarchie des rôles)
    public ResponseEntity<Map<String, String>> deleteContent(@PathVariable Long id) {
        homeContentService.delete(id);

        Map<String, String> response = new HashMap<>();
        response.put("message", "Le contenu a été supprimé avec succès.");

        return ResponseEntity.ok(response);
    }

    @GetMapping("/contents")
    public ResponseEntity<List<HomeContent>> getActiveContents() {
        return ResponseEntity.ok(homeContentService.findAllActive());
    }
}