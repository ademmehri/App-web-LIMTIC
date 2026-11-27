package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuthDtoss.*;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.dto.DomaineDtos.DomainesInteretsRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.service.AuthService;
import org.projetweb.projetweb.service.CompteAdminService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Profil du compte connecté (/api/compte) et gestion des comptes (/api/admin/comptes).
 * Toutes les réponses passent par CompteDto : jamais de mot de passe ni de hash.
 * « ADMIN » couvre aussi le directeur (hiérarchie des rôles, SecurityConfig).
 */
@RestController
@RequiredArgsConstructor
public class CompteController {

    private final AuthService        authService;
    private final CompteAdminService compteAdminService;
    private final CompteRepository   compteRepository;

    // =========================================================================
    //  PROFIL UTILISATEUR  — /api/compte
    // =========================================================================

    /** GET /api/compte/moi — Voir son propre profil */
    @GetMapping("/api/compte/moi")
    public ResponseEntity<CompteDto> monProfil(
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(CompteDto.de(compte));
    }

    /** PUT /api/compte/moi — Modifier ses informations personnelles (renvoie de nouveaux jetons). */
    @PutMapping("/api/compte/moi")
    public ResponseEntity<AuthResponse> modifierProfil(
            @AuthenticationPrincipal Compte compte,
            @Valid @RequestBody ModificationCompteRequest request) {
        compteAdminService.appliquerIdentite(compte, request);
        compteRepository.save(compte);
        return ResponseEntity.ok(authService.regenererTokens(compte));
    }

    /** PUT /api/compte/moi/mot-de-passe — Changer son mot de passe */
    @PutMapping("/api/compte/moi/mot-de-passe")
    public ResponseEntity<Map<String, String>> changerMotDePasse(
            @AuthenticationPrincipal Compte compte,
            @Valid @RequestBody ChangerMotDePasseRequest request) {

        authService.changerMotDePasse(compte, request);
        return ResponseEntity.ok(
                Map.of("message", "Mot de passe modifié avec succès."));
    }

    // =========================================================================
    //  DOMAINES D'INTÉRÊT
    // =========================================================================

    /** GET /api/compte/domaines — domaines d'intérêt du compte connecté. */
    @GetMapping("/api/compte/domaines")
    public ResponseEntity<List<DomaineSimpleDto>> obtenirDomaines(
            @AuthenticationPrincipal Compte compte) {

        return ResponseEntity.ok(
                authService.obtenirDomainesInterets(compte));
    }

    /** PUT /api/compte/domaines — Body : { "domaineIds": [1, 3, 7] } */
    @PutMapping("/api/compte/domaines")
    public ResponseEntity<List<DomaineSimpleDto>> mettreAJourDomaines(
            @AuthenticationPrincipal Compte compte,
            @Valid @RequestBody DomainesInteretsRequest request) {
        return ResponseEntity.ok(
                authService.mettreAJourDomainesInterets(compte, request.getDomaineIds()));
    }

    // =========================================================================
    //  ESPACE ADMIN  — /api/admin/comptes
    // =========================================================================

    /** GET /api/admin/comptes — Lister tous les comptes */
    @GetMapping("/api/admin/comptes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<CompteDto>> listerComptes() {
        return ResponseEntity.ok(compteAdminService.lister());
    }

    /** GET /api/admin/comptes/{id} — Voir le détail d'un compte */
    @GetMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CompteDto> voirCompte(@PathVariable Long id) {
        return ResponseEntity.ok(compteAdminService.obtenir(id));
    }

    /** POST /api/admin/comptes — Créer un compte avec rôle spécifique (jamais directeur). */
    @PostMapping("/api/admin/comptes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CompteDto> creerCompte(
            @Valid @RequestBody CreationCompteAdminRequest request) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(compteAdminService.creer(request));
    }

    /** PUT /api/admin/comptes/{id} — Modifier nom, prénom et e-mail : { "nom", "prenom", "email" } */
    @PutMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CompteDto> modifierCompte(
            @PathVariable Long id,
            @Valid @RequestBody ModificationCompteRequest request,
            @AuthenticationPrincipal Compte acteur) {
        return ResponseEntity.ok(compteAdminService.modifier(id, request, acteur));
    }

    /** PATCH /api/admin/comptes/{id}/role — { "role": "ROLE_MODERATEUR" } */
    @PatchMapping("/api/admin/comptes/{id}/role")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CompteDto> changerRole(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal Compte acteur) {
        return ResponseEntity.ok(compteAdminService.changerRole(id, body.get("role"), acteur));
    }

    /** PATCH /api/admin/comptes/{id}/activer — { "actif": false } */
    @PatchMapping("/api/admin/comptes/{id}/activer")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> toggleActif(
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body,
            @AuthenticationPrincipal Compte acteur) {
        CompteDto compte = compteAdminService.changerActif(id, body.getOrDefault("actif", true), acteur);
        String statut = compte.actif() ? "activé" : "désactivé";
        return ResponseEntity.ok(Map.of("message", "Compte " + statut + "."));
    }

    /** DELETE /api/admin/comptes/{id} — Supprimer un compte */
    @DeleteMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> supprimerCompte(
            @PathVariable Long id,
            @AuthenticationPrincipal Compte acteur) {
        compteAdminService.supprimer(id, acteur);
        return ResponseEntity.ok(Map.of("message", "Compte supprimé avec succès."));
    }
}
