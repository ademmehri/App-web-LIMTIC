package org.projetweb.projetweb.controller.site;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.SiteDtos.PageLegaleDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.site.PageLegaleService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * Pages légales (Y-16) : confidentialite, mentions-legales. Lecture publique de la version publiée ;
 * lecture de travail pour l'administration ; écriture et publication par le directeur seulement.
 */
@RestController
@RequiredArgsConstructor
public class PagesLegalesController {

    private final PageLegaleService service;

    @GetMapping("/api/pages-legales/{code}")
    public Bundle publique(@PathVariable String code) {
        return service.publique(code);
    }

    @GetMapping("/api/admin/pages-legales/{code}")
    @PreAuthorize("hasRole('ADMIN')")
    public Bundle admin(@PathVariable String code) {
        return service.admin(code);
    }

    @PutMapping("/api/admin/pages-legales/complements")
    @PreAuthorize("hasRole('DIRECTEUR')")
    public Complements modifierComplements(@Valid @RequestBody Complements corps,
                                           @AuthenticationPrincipal Compte compte) {
        return service.modifierComplements(corps, compte);
    }

    @PutMapping("/api/admin/pages-legales/{code}")
    @PreAuthorize("hasRole('DIRECTEUR')")
    public Page enregistrer(@PathVariable String code, @Valid @RequestBody MiseAJour corps,
                            @AuthenticationPrincipal Compte compte) {
        return service.enregistrer(code, corps, compte);
    }
}
