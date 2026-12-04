package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.dto.DomaineDtos.DomainesInteretsRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.service.AuditService;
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

    private final AuthService authService;
    private final CompteRepository compteRepository;
    private final AuditService auditService;
    private final org.projetweb.projetweb.repository.PasswordResetTokenRepository passwordResetTokenRepository;
    private final org.projetweb.projetweb.service.RefreshTokenService refreshTokenService;

    // =========================================================================
    //  PROFIL UTILISATEUR  — /api/compte
    // =========================================================================

    @GetMapping("/api/compte/moi")
    public ResponseEntity<CompteResponseDto> monProfil(
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(CompteResponseDto.from(compte));
    }

    @PutMapping("/api/compte/moi")
    public ResponseEntity<?> modifierProfil(
            @AuthenticationPrincipal Compte compte,
            @RequestBody Map<String, String> body) {

        String nom = body.getOrDefault("nom", compte.getNom());
        String prenom = body.getOrDefault("prenom", compte.getPrenom());
        String email = body.getOrDefault("email", compte.getEmail());

        if (!email.equals(compte.getEmail()) && compteRepository.existsByEmail(email)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Cet email est déjà utilisé."));
        }

        compte.setNom(nom);
        compte.setPrenom(prenom);
        compte.setEmail(email);
        compteRepository.save(compte);
        auditService.enregistrer(compte, "MODIFICATION", "COMPTE", compte.getId(),
                compte.getPrenom() + " " + compte.getNom(), "Modification du profil");

        return ResponseEntity.ok(authService.regenererTokens(compte));
    }

    @PutMapping("/api/compte/moi/mot-de-passe")
    public ResponseEntity<Map<String, String>> changerMotDePasse(
            @AuthenticationPrincipal Compte compte,
            @Valid @RequestBody ChangerMotDePasseRequest request) {

        authService.changerMotDePasse(compte, request);
        auditService.enregistrer(compte, "MODIFICATION", "COMPTE", compte.getId(),
                compte.getEmail(), "Changement de mot de passe");
        return ResponseEntity.ok(Map.of("message", "Mot de passe modifié avec succès."));
    }

    @GetMapping("/api/compte/domaines")
    public ResponseEntity<List<DomaineSimpleDto>> obtenirDomaines(
            @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(authService.obtenirDomainesInterets(compte));
    }

    @PutMapping("/api/compte/domaines")
    public ResponseEntity<?> mettreAJourDomaines(
            @AuthenticationPrincipal Compte compte,
            @Valid @RequestBody DomainesInteretsRequest request) {
        try {
            return ResponseEntity.ok(
                    authService.mettreAJourDomainesInterets(compte, request.getDomaineIds()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // =========================================================================
    //  ESPACE ADMIN  — /api/admin/comptes
    // =========================================================================

    @GetMapping("/api/admin/comptes")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<List<CompteResponseDto>> listerComptes() {
        return ResponseEntity.ok(compteRepository.findAll().stream()
                .map(CompteResponseDto::from)
                .toList());
    }

    @GetMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'DIRECTEUR')")
    public ResponseEntity<CompteResponseDto> voirCompte(@PathVariable Long id) {
        return compteRepository.findById(id)
                .map(CompteResponseDto::from)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/api/admin/comptes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CompteResponseDto> creerCompte(
            @AuthenticationPrincipal Compte caller,
            @Valid @RequestBody CreationCompteAdminRequest request) {
        Compte created = authService.creerCompteAdminn(request);
        auditService.enregistrer(caller, "CREATION", "COMPTE", created.getId(),
                created.getPrenom() + " " + created.getNom(), "Création de compte (" + created.getRole() + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(CompteResponseDto.from(created));
    }

    @PutMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> modifierCompte(
            @AuthenticationPrincipal Compte caller,
            @PathVariable Long id,
            @Valid @RequestBody ModifierCompteAdminRequest request) {
        return compteRepository.findById(id).map(compte -> {
            if (!request.getEmail().equals(compte.getEmail())
                    && compteRepository.existsByEmail(request.getEmail())) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body((Object) Map.of("message", "Cet email est déjà utilisé."));
            }
            compte.setNom(request.getNom());
            compte.setPrenom(request.getPrenom());
            compte.setEmail(request.getEmail());
            Compte saved = compteRepository.save(compte);
            auditService.enregistrer(caller, "MODIFICATION", "COMPTE", saved.getId(),
                    saved.getPrenom() + " " + saved.getNom(), "Mise à jour des informations du compte");
            return ResponseEntity.ok((Object) CompteResponseDto.from(saved));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/api/admin/comptes/{id}/role")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CompteResponseDto> changerRole(
            @AuthenticationPrincipal Compte caller,
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {

        return compteRepository.findById(id).map(compte -> {
            Role nouveauRole = Role.valueOf(body.get("role"));
            compte.setRole(nouveauRole);
            Compte saved = compteRepository.save(compte);
            auditService.enregistrer(caller, "MODIFICATION", "COMPTE", saved.getId(),
                    saved.getPrenom() + " " + saved.getNom(), "Changement de rôle → " + nouveauRole.name());
            return ResponseEntity.ok(CompteResponseDto.from(saved));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/api/admin/comptes/{id}/activer")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> toggleActif(
            @AuthenticationPrincipal Compte caller,
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body) {

        return compteRepository.findById(id).map(compte -> {
            boolean actif = body.getOrDefault("actif", true);
            compte.setActif(actif);
            compteRepository.save(compte);
            String statut = actif ? "activé" : "désactivé";
            auditService.enregistrer(caller, "MODIFICATION", "COMPTE", compte.getId(),
                    compte.getPrenom() + " " + compte.getNom(), "Compte " + statut);
            return ResponseEntity.ok(Map.of("message", "Compte " + statut + "."));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/api/admin/comptes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> supprimerCompte(
            @AuthenticationPrincipal Compte caller,
            @PathVariable Long id) {

        return compteRepository.findById(id).map(compte -> {
            String label = compte.getPrenom() + " " + compte.getNom();
            passwordResetTokenRepository.deleteByCompte(compte);
            refreshTokenService.supprimerParCompte(compte);
            compteRepository.deleteById(id);
            auditService.enregistrer(caller, "SUPPRESSION", "COMPTE", null, label, "Suppression du compte");
            return ResponseEntity.ok(Map.of("message", "Compte supprimé avec succès."));
        }).orElse(ResponseEntity.notFound().build());
    }
}
