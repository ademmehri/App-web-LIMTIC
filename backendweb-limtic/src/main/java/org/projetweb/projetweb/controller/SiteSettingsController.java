package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.SiteSettingsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequiredArgsConstructor
public class SiteSettingsController {

    private final SiteSettingsService settingsService;

    // ── Endpoints publics ──────────────────────────────────────────────────────

    /** GET /api/parametres — vue complète (navbar, pied de page, favicon, SEO…) */
    @GetMapping("/api/parametres")
    public ResponseEntity<Map<String, Object>> getParametres() {
        return ResponseEntity.ok(settingsService.getPublicSettings());
    }

    /** GET /api/parametres/contact — coordonnées et réseaux sociaux */
    @GetMapping("/api/parametres/contact")
    public ResponseEntity<Map<String, Object>> getContact() {
        return ResponseEntity.ok(settingsService.getContactSettings());
    }

    // ── Endpoints admin ────────────────────────────────────────────────────────

    /** PUT /api/admin/parametres/identite */
    @PutMapping("/api/admin/parametres/identite")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> mettreAJourIdentite(
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(settingsService.mettreAJourIdentite(body, compte));
    }

    /** PUT /api/admin/parametres/seo */
    @PutMapping("/api/admin/parametres/seo")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> mettreAJourSeo(
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(settingsService.mettreAJourSeo(body, compte));
    }

    /** PUT /api/admin/parametres/contact */
    @PutMapping("/api/admin/parametres/contact")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> mettreAJourContact(
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(settingsService.mettreAJourContact(body, compte));
    }

    /**
     * POST /api/admin/parametres/fichiers/{nom}
     * nom : logo-clair | logo-sombre | favicon | partage
     */
    @PostMapping("/api/admin/parametres/fichiers/{nom}")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<?> televerserFichier(
            @PathVariable String nom,
            @RequestParam("fichier") MultipartFile fichier,
            @AuthenticationPrincipal Compte compte) {
        try {
            return ResponseEntity.ok(settingsService.enregistrerFichier(nom, fichier, compte));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "Erreur lors de l'enregistrement."));
        }
    }

    /**
     * DELETE /api/admin/parametres/fichiers/{nom} → 204
     */
    @DeleteMapping("/api/admin/parametres/fichiers/{nom}")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Void> supprimerFichier(
            @PathVariable String nom,
            @AuthenticationPrincipal Compte compte) {
        settingsService.supprimerFichier(nom, compte);
        return ResponseEntity.noContent().build();
    }
}
