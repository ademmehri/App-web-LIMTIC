package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ProductionDtos.ProductionRequest;
import org.projetweb.projetweb.dto.ProductionDtos.ProductionResponse;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ProductionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * F8, F10, F11 : CRUD des ouvrages, brevets et obtentions végétales (cahier des charges :
 * /api/forms/{categorie}). Soumission / validation / rejet : POST /api/forms/{categorie}/{id}/soumettre|valider|rejeter
 * (FormulaireWorkflowController). Les formulaires F7 et F9 sont des vues de /api/publications.
 */
@RestController
@RequestMapping("/api/forms")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
public class ProductionController {

    private final ProductionService productionService;

    @GetMapping("/{categorie:ouvrages|brevets|obtentions-vegetales}")
    public List<ProductionResponse> lister(@PathVariable String categorie,
                                           @AuthenticationPrincipal Compte compte) {
        return productionService.lister(categorie, compte);
    }

    @GetMapping("/{categorie:ouvrages|brevets|obtentions-vegetales}/{id:\\d+}")
    public ProductionResponse consulter(@PathVariable String categorie, @PathVariable Long id,
                                        @AuthenticationPrincipal Compte compte) {
        return productionService.trouver(categorie, id, compte);
    }

    @PostMapping("/{categorie:ouvrages|brevets|obtentions-vegetales}")
    public ResponseEntity<ProductionResponse> creer(@PathVariable String categorie,
                                                    @Valid @RequestBody ProductionRequest request,
                                                    @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(productionService.creer(categorie, request, compte));
    }

    @PutMapping("/{categorie:ouvrages|brevets|obtentions-vegetales}/{id:\\d+}")
    public ProductionResponse modifier(@PathVariable String categorie, @PathVariable Long id,
                                       @Valid @RequestBody ProductionRequest request,
                                       @AuthenticationPrincipal Compte compte) {
        return productionService.modifier(categorie, id, request, compte);
    }

    @DeleteMapping("/{categorie:ouvrages|brevets|obtentions-vegetales}/{id:\\d+}")
    public Map<String, String> supprimer(@PathVariable String categorie, @PathVariable Long id,
                                         @AuthenticationPrincipal Compte compte) {
        productionService.supprimer(categorie, id, compte);
        return Map.of("message", "Enregistrement supprimé avec succès.");
    }
}
