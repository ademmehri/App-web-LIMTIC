package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.FormulaireResumeDto;
import org.projetweb.projetweb.dto.MembreDtos.FormulaireStatutDto;
import org.projetweb.projetweb.dto.MembreDtos.RejetRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.service.WorkflowService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/forms")
@PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
@RequiredArgsConstructor
public class FormulaireWorkflowController {

    private final WorkflowService workflow;

    /** Brouillon -> Soumis (admin, ou chercheur proprietaire). */
    @PostMapping("/{categorie}/{id}/soumettre")
    public FormulaireStatutDto soumettre(@PathVariable String categorie, @PathVariable Long id,
                                         @AuthenticationPrincipal Compte compte) {
        return workflow.soumettre(categorie, id, compte);
    }

    /** Soumis -> Valide (admin). */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{categorie}/{id}/valider")
    public FormulaireStatutDto valider(@PathVariable String categorie, @PathVariable Long id,
                                       @AuthenticationPrincipal Compte compte) {
        return workflow.valider(categorie, id, compte);
    }

    /** Soumis -> Brouillon, avec motif obligatoire (admin). */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{categorie}/{id}/rejeter")
    public FormulaireStatutDto rejeter(@PathVariable String categorie, @PathVariable Long id,
                                       @Valid @RequestBody RejetRequest r,
                                       @AuthenticationPrincipal Compte compte) {
        return workflow.rejeter(categorie, id, r.motif(), compte);
    }

    /** Suivi : tout ce qui est en attente, par categorie / statut / annee (admin). */
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/resume")
    public List<FormulaireResumeDto> resume(@RequestParam(required = false) String categorie,
                                            @RequestParam(required = false) StatutValidation statutValidation,
                                            @RequestParam(required = false) Integer annee) {
        return workflow.resume(categorie, statutValidation, annee);
    }
}