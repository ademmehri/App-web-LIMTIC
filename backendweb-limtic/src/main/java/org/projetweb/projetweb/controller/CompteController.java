package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuthDtoss.*;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.dto.DomaineDtos.DomainesInteretsRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.service.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class CompteController {

    private final AuthService      authService;
    private final CompteRepository compteRepository;

    // =========================================================================
    //  PROFIL UTILISATEUR  — /api/compte
    // =========================================================================

    /** GET /api/compte/moi — Voir son propre profil */
    @GetMapping("/api/compte/moi")
    public ResponseEntity<Compte> monProfil(
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(compte);
    }

    /** PUT /api/compte/moi — Modifier ses informations personnelles */
    @PutMapping("/api/compte/moi")
    public ResponseEntity<?> modifierProfil(
            @AuthenticationPrincipal Compte compte,
            @RequestBody Map<String, String> body) {

        String nom    = body.getOrDefault("nom",    compte.getNom());
        String prenom = body.getOrDefault("prenom", compte.getPrenom());
        String email  = body.getOrDefault("email",  compte.getEmail());

        if (!email.equals(compte.getEmail()) &&
                compteRepository.existsByEmail(email)) {
            return ResponseEntity
                    .status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Cet email est déjà utilisé."));
        }

        compte.setNom(nom);
        compte.setPrenom(prenom);
        compte.setEmail(email);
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
    //  DOMAINES D'INTÉRÊT  ← NOUVEAU BLOC
    // =========================================================================

    /**
     * GET /api/compte/domaines
     * Récupérer les domaines d'intérêt du compte connecté.
     */
    @GetMapping("/api/compte/domaines")
    public ResponseEntity<List<DomaineSimpleDto>> obtenirDomaines(
            @AuthenticationPrincipal Compte compte) {

        return ResponseEntity.ok(
                authService.obtenirDomainesInterets(compte));
    }

    /**
     * PUT /api/compte/domaines
     * Remplacer les domaines d'intérêt du compte connecté.
     * Body : { "domaineIds": [1, 3, 7] }
     */
    @PutMapping("/api/compte/domaines")
    public ResponseEntity<?> mettreAJourDomaines(
            @AuthenticationPrincipal Compte compte,
            @Valid @RequestBody org.projetweb.projetweb.dto.DomaineDtos.DomainesInteretsRequest request) {

        try {
            List<DomaineSimpleDto> domaines =
                    authService.mettreAJourDomainesInterets(
                            compte, request.getDomaineIds());
            return ResponseEntity.ok(domaines);

        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", e.getMessage()));
        }
    }

    // =========================================================================
    //  ESPACE ADMIN  — /api/admin/comptes
    // =========================================================================

    /** GET /api/admin/comptes — Lister tous les comptes */
    @GetMapping("/api/admin/comptes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Compte>> listerComptes() {
        return ResponseEntity.ok(compteRepository.findAll());
    }

    /** GET /api/admin/comptes/{id} — Voir le détail d'un compte */
    @GetMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Compte> voirCompte(@PathVariable Long id) {
        return compteRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** POST /api/admin/comptes — Créer un compte avec rôle spécifique */
    @PostMapping("/api/admin/comptes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Compte> creerCompte(
            @Valid @RequestBody CreationCompteAdminRequest request) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(authService.creerCompteAdminn(request));
    }

    /** PATCH /api/admin/comptes/{id}/role — Modifier le rôle d'un compte */
    @PatchMapping("/api/admin/comptes/{id}/role")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Compte> changerRole(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {

        return compteRepository.findById(id).map(compte -> {
            compte.setRole(Role.valueOf(body.get("role")));
            return ResponseEntity.ok(compteRepository.save(compte));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** PATCH /api/admin/comptes/{id}/activer — Activer/désactiver un compte */
    @PatchMapping("/api/admin/comptes/{id}/activer")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> toggleActif(
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body) {

        return compteRepository.findById(id).map(compte -> {
            compte.setActif(body.getOrDefault("actif", true));
            compteRepository.save(compte);
            String statut = compte.isActif() ? "activé" : "désactivé";
            return ResponseEntity.ok(Map.of("message", "Compte " + statut + "."));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** DELETE /api/admin/comptes/{id} — Supprimer un compte */
    @DeleteMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> supprimerCompte(
            @PathVariable Long id) {

        if (!compteRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        compteRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Compte supprimé avec succès."));
    }
}