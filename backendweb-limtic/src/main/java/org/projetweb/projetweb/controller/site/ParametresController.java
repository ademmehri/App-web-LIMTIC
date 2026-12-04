package org.projetweb.projetweb.controller.site;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.site.ParametresService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** Paramètres généraux du site (Y-14). Lecture publique, écriture administrateur et directeur. */
@RestController
@RequiredArgsConstructor
public class ParametresController {

    private final ParametresService service;

    @GetMapping("/api/parametres")
    public SiteParametres tout() {
        return service.tout();
    }

    @GetMapping("/api/parametres/contact")
    public Contact contact() {
        return service.contact();
    }

    /** PUT /api/admin/parametres/contact (appelé par le front) ; PUT /api/parametres/contact en alias. */
    @PutMapping({"/api/admin/parametres/contact", "/api/parametres/contact"})
    @PreAuthorize("hasRole('ADMIN')")
    public Contact modifierContact(@Valid @RequestBody ContactRequest corps, @AuthenticationPrincipal Compte compte) {
        return service.modifierContact(corps, compte);
    }

    @PutMapping("/api/admin/parametres/identite")
    @PreAuthorize("hasRole('ADMIN')")
    public Identite modifierIdentite(@Valid @RequestBody Identite corps, @AuthenticationPrincipal Compte compte) {
        return service.modifierIdentite(corps, compte);
    }

    @PutMapping("/api/admin/parametres/seo")
    @PreAuthorize("hasRole('ADMIN')")
    public Seo modifierSeo(@Valid @RequestBody Seo corps, @AuthenticationPrincipal Compte compte) {
        return service.modifierSeo(corps, compte);
    }

    @PutMapping("/api/admin/parametres/reseaux")
    @PreAuthorize("hasRole('ADMIN')")
    public Contact modifierReseaux(@Valid @RequestBody ReseauxRequest corps, @AuthenticationPrincipal Compte compte) {
        return service.modifierReseaux(corps, compte);
    }

    /** type : logo-clair, logo-sombre, favicon, partage ; champ multipart « fichier ». */
    @PostMapping(value = "/api/admin/parametres/fichiers/{type}", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN')")
    public FichierEnvoye envoyerFichier(@PathVariable String type, @RequestParam("fichier") MultipartFile fichier,
                                        @AuthenticationPrincipal Compte compte) {
        return new FichierEnvoye(service.envoyerFichier(type, fichier, compte));
    }

    @DeleteMapping("/api/admin/parametres/fichiers/{type}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> supprimerFichier(@PathVariable String type, @AuthenticationPrincipal Compte compte) {
        service.supprimerFichier(type, compte);
        return ResponseEntity.noContent().build();
    }
}
