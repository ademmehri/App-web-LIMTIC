package org.projetweb.projetweb.controller.rapport;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.RapportDtos.FormulaireDtos.*;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Ligne;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.rapport.FormulairesRapportService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * Formulaires propres au rapport (Y-19), à côté du workflow d'Iheb (/api/forms/{categorie}/{id}/…) :
 * F2 et F18 (formulaire unique par année), F8, F10, F11 et F16 (une ligne par élément).
 */
@RestController
@RequestMapping("/api/forms")
@PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
@RequiredArgsConstructor
public class FormulairesRapportController {

    private final FormulairesRapportService formulaires;

    @GetMapping("/F2")
    public Resume resume(@RequestParam int annee) {
        return formulaires.resume(annee);
    }

    /** { annee, historique, thematiques, bilan, soumettre } ; 500 caractères au plus par texte. */
    @PutMapping("/F2")
    public Resume enregistrerResume(@Valid @RequestBody ResumeRequest r, @AuthenticationPrincipal Compte compte) {
        return formulaires.enregistrerResume(r, compte);
    }

    @GetMapping("/F18")
    public Budget budget(@RequestParam int annee) {
        return formulaires.budget(annee);
    }

    /** { annee, lignes: [ { rubrique, alloue, engage } ], soumettre } ; reliquat calculé. */
    @PutMapping("/F18")
    public Budget enregistrerBudget(@Valid @RequestBody BudgetRequest r, @AuthenticationPrincipal Compte compte) {
        return formulaires.enregistrerBudget(r, compte);
    }

    /** F8, F10, F11, F16 : { annee, valeurs } → ligne au format SectionRow (BROUILLON). */
    @PostMapping("/{code:F\\d{1,2}}")
    @ResponseStatus(HttpStatus.CREATED)
    public Ligne creer(@PathVariable String code, @Valid @RequestBody SaisieRequest r,
                       @AuthenticationPrincipal Compte compte) {
        return formulaires.creer(code, r, compte);
    }

    @PutMapping("/{code:F\\d{1,2}}/{id}")
    public Ligne modifier(@PathVariable String code, @PathVariable String id, @Valid @RequestBody SaisieRequest r,
                          @AuthenticationPrincipal Compte compte) {
        return formulaires.modifier(code, id, r, compte);
    }

    @DeleteMapping("/{code:F\\d{1,2}}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable String code, @PathVariable String id, @RequestParam int annee,
                          @AuthenticationPrincipal Compte compte) {
        formulaires.supprimer(code, id, annee, compte);
    }

    /** F16 : convention signée (PDF, 10 Mo), multipart « fichier ». */
    @PostMapping(value = "/{code:F\\d{1,2}}/{id}/fichiers/{champ}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public FichierEnvoye fichier(@PathVariable String code, @PathVariable String id, @PathVariable String champ,
                                 @RequestParam int annee, @RequestParam("fichier") MultipartFile fichier,
                                 @AuthenticationPrincipal Compte compte) {
        return formulaires.envoyerFichier(code, id, champ, annee, fichier, compte);
    }
}
