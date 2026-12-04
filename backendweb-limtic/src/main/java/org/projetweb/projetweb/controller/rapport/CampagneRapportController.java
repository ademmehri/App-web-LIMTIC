package org.projetweb.projetweb.controller.rapport;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.Correspondances;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.CorrespondancesRequest;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.*;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.rapport.CampagneService;
import org.projetweb.projetweb.service.rapport.Rubriques;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Campagnes du rapport (Y-17, Y-18). Lecture : chercheurs, administration, direction. Pilotage
 * (création, paramètres, étapes, reprise) : administrateur et directeur ; passage forcé et réouverture :
 * directeur seulement (vérifié par {@code RegleCampagne}).
 */
@RestController
@RequestMapping("/api/report")
@PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
@RequiredArgsConstructor
public class CampagneRapportController {

    private final CampagneService campagnes;
    private final RecapitulatifService recapitulatif;

    /** Configuration des rubriques F1 à F18 (intitulés, groupes, sources, colonnes, complétude). */
    @GetMapping("/rubriques")
    public List<Rubriques.Rubrique> rubriques() {
        return Rubriques.toutes();
    }

    /** Correspondances du récapitulatif : indexations « impactées » et table grade → corps (lecture). */
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/correspondances")
    public Correspondances correspondances() {
        return recapitulatif.correspondances();
    }

    /** Indexations comptées comme « publication impactée » (le grade → corps se règle sur /api/admin/grade-corps). */
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/correspondances")
    public Correspondances modifierCorrespondances(@Valid @RequestBody CorrespondancesRequest r,
                                                   @AuthenticationPrincipal Compte compte) {
        return recapitulatif.modifierCorrespondances(r, compte);
    }

    @GetMapping("/campaigns")
    public List<Campagne> liste() {
        return campagnes.liste();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/campaigns")
    @ResponseStatus(HttpStatus.CREATED)
    public Campagne creer(@Valid @RequestBody CreationRequest r, @AuthenticationPrincipal Compte compte) {
        return campagnes.creer(r.annee(), compte);
    }

    @GetMapping("/campaigns/{year:\\d{4}}")
    public CampagneDetail detail(@PathVariable int year) {
        return campagnes.detail(year);
    }

    /** { statut | etape, motif?, force? } */
    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/campaigns/{year:\\d{4}}/status")
    public CampagneDetail etape(@PathVariable int year, @Valid @RequestBody ChangementEtapeRequest r,
                                @AuthenticationPrincipal Compte compte) {
        return campagnes.changerEtape(year, r, compte);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/campaigns/{year:\\d{4}}/transition-checks")
    public List<Passage> passages(@PathVariable int year) {
        return campagnes.passages(year);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/campaigns/{year:\\d{4}}/settings")
    public CampagneDetail parametres(@PathVariable int year, @Valid @RequestBody Parametres p,
                                     @AuthenticationPrincipal Compte compte) {
        return campagnes.modifierParametres(year, p, compte);
    }

    /** { apercu: true } (par défaut) : aperçu seulement ; { apercu: false } : reprise. */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/campaigns/{year:\\d{4}}/carry-over")
    public Reprise reprise(@PathVariable int year, @RequestBody(required = false) RepriseRequest r,
                           @AuthenticationPrincipal Compte compte) {
        return campagnes.reprendre(year, r == null || r.estApercu(), compte);
    }
}
