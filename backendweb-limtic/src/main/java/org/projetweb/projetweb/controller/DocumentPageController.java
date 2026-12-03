
package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;

import org.projetweb.projetweb.dto.DocumentDto.DocumentPageResponseDto;
import org.projetweb.projetweb.service.DocumentExtractionService;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/documents")
@RequiredArgsConstructor
public class DocumentPageController {

    private final DocumentExtractionService extractionService;

    @GetMapping("/{id}/pages")
    @PreAuthorize("hasAnyRole('MODERATEUR', 'ADMIN')")
    public ResponseEntity<List<DocumentPageResponseDto>> obtenirPages(
            @PathVariable Long id) {

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean gestionnaire = auth != null && auth.getAuthorities().stream()
            .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN")
                || a.getAuthority().equals("ROLE_DIRECTEUR")
                || a.getAuthority().equals("ROLE_MODERATEUR"));

        return ResponseEntity.ok(
            extractionService.trouverPages(id, gestionnaire)
        );
    }
}
