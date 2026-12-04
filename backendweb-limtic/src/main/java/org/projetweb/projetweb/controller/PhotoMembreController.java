package org.projetweb.projetweb.controller;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.PhotoMembreService;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

/** POST /api/admin/{chercheurs|doctorants|masteriens|cadres}/{id}/photo (multipart {@code photo}) — BUG-15. */
@RestController
public class PhotoMembreController {

    private final PhotoMembreService photos;

    public PhotoMembreController(PhotoMembreService photos) {
        this.photos = photos;
    }

    @PostMapping(value = "/api/admin/{type:chercheurs|doctorants|masteriens|cadres}/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, String> envoyer(@PathVariable String type, @PathVariable Long id, @RequestParam("photo") MultipartFile photo,
                                       @AuthenticationPrincipal Compte acteur) {
        return photos.enregistrer(type, id, photo, acteur);
    }
}
