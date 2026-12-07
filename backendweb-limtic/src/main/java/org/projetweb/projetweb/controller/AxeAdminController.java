package org.projetweb.projetweb.controller;

import org.projetweb.projetweb.dto.MembreDtos.AxeDetailDto;
import org.projetweb.projetweb.dto.MembreDtos.AxeModificationRequest;
import org.projetweb.projetweb.service.AxeAdminService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/** Page publique d'un axe, modifiée depuis l'administration. */
@RestController
@RequestMapping("/api/admin/axes")
public class AxeAdminController {

    private final AxeAdminService service;

    public AxeAdminController(AxeAdminService service) {
        this.service = service;
    }

    /**
     * Multipart : « donnees » (JSON), « imagePrincipale » et « imageSecondaire » facultatives,
     * « galerie » (une partie par nouvelle photo, dans l'ordre des photos sans identifiant).
     */
    @PutMapping(value = "/{id}", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN')")
    public AxeDetailDto modifier(@PathVariable Long id,
                                 @RequestPart("donnees") AxeModificationRequest donnees,
                                 @RequestPart(value = "imagePrincipale", required = false) MultipartFile imagePrincipale,
                                 @RequestPart(value = "imageSecondaire", required = false) MultipartFile imageSecondaire,
                                 @RequestPart(value = "galerie", required = false) List<MultipartFile> galerie) {
        return service.modifier(id, donnees, imagePrincipale, imageSecondaire, galerie);
    }
}
