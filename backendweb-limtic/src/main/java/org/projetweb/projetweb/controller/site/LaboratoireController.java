package org.projetweb.projetweb.controller.site;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.SiteDtos.DirectionDtos;
import org.projetweb.projetweb.dto.SiteDtos.LaboratoireDtos.Presentation;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.site.DirectionService;
import org.projetweb.projetweb.service.site.LaboratoireService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import java.util.LinkedHashMap;
import java.util.Map;

/** Présentation du laboratoire (Y-15) et page de la direction. */
@RestController
@RequiredArgsConstructor
public class LaboratoireController {

    private final LaboratoireService laboratoire;
    private final DirectionService direction;

    // ── Présentation ─────────────────────────────────────────────────

    @GetMapping("/api/laboratoire/presentation")
    public Presentation presentation() {
        return laboratoire.publique();
    }

    @GetMapping("/api/admin/laboratoire/presentation")
    @PreAuthorize("hasRole('ADMIN')")
    public Presentation presentationAdmin() {
        return laboratoire.admin();
    }

    /**
     * Multipart : « donnees » (JSON) et les fichiers photo_{mission|vision|histoire}_{0|1},
     * couverture, video, photoFonctionnement, temoignage_{n}.
     */
    @PutMapping(value = "/api/admin/laboratoire/presentation", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN')")
    public Presentation enregistrerPresentation(@RequestPart("donnees") Presentation donnees,
                                                MultipartHttpServletRequest requete,
                                                @AuthenticationPrincipal Compte compte) {
        Map<String, MultipartFile> fichiers = new LinkedHashMap<>(requete.getFileMap());
        fichiers.remove("donnees"); // la partie JSON est envoyée comme un Blob
        return laboratoire.enregistrer(donnees, fichiers, compte);
    }

    // ── Direction ────────────────────────────────────────────────────

    @GetMapping("/api/laboratoire/directeur")
    public DirectionDtos.Directeur directeur() {
        return direction.lire();
    }

    /** Écran de gestion : le directeur même si sa fiche n'est pas validée ; 204 si aucun n'est désigné. */
    @GetMapping("/api/admin/laboratoire/directeur")
    @PreAuthorize("hasRole('ADMIN')")
    public org.springframework.http.ResponseEntity<DirectionDtos.Directeur> directeurGestion() {
        return direction.lireGestion().map(org.springframework.http.ResponseEntity::ok)
                .orElseGet(() -> org.springframework.http.ResponseEntity.noContent().build());
    }

    /**
     * Multipart : « donnees » (JSON), « signature » et « portrait » facultatifs. Administration et direction
     * (ROLE_DIRECTEUR hérite d'ADMIN) ; la fiche choisie devient celle du directeur.
     */
    @PutMapping(value = "/api/admin/laboratoire/directeur", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN')")
    public DirectionDtos.Directeur enregistrerDirecteur(
            @Valid @RequestPart("donnees") DirectionDtos.MiseAJour donnees,
            @RequestPart(value = "signature", required = false) MultipartFile signature,
            @RequestPart(value = "portrait", required = false) MultipartFile portrait,
            @AuthenticationPrincipal Compte compte) {
        return direction.enregistrer(donnees, signature, portrait, compte);
    }
}
