package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.MasterSoutenuDto;
import org.projetweb.projetweb.dto.MembreDtos.MasterSoutenuRequest;
import org.projetweb.projetweb.dto.MembreDtos.TheseDto;
import org.projetweb.projetweb.dto.MembreDtos.TheseRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.ChercheurService;
import org.projetweb.projetweb.service.MasterSoutenuService;
import org.projetweb.projetweb.service.TheseService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chercheur")
@PreAuthorize("hasRole('MODERATEUR')")
@RequiredArgsConstructor
public class MesFormulairesChercheurController {

    private final ChercheurService chercheurService;
    private final TheseService theseService;
    private final MasterSoutenuService masterService;

    @GetMapping("/mes-theses")
    public List<TheseDto> mesTheses(@AuthenticationPrincipal Compte compte) {
        return theseService.listerPourChercheur(chercheurService.trouverParCompte(compte));
    }

    @PutMapping("/mes-theses/{id}")
    public TheseDto completerThese(@AuthenticationPrincipal Compte compte, @PathVariable Long id,
                                   @Valid @RequestBody TheseRequest r) {
        return theseService.completerPourChercheur(chercheurService.trouverParCompte(compte), id, r);
    }

    @GetMapping("/mes-masters")
    public List<MasterSoutenuDto> mesMasters(@AuthenticationPrincipal Compte compte) {
        return masterService.listerPourChercheur(chercheurService.trouverParCompte(compte));
    }

    @PutMapping("/mes-masters/{id}")
    public MasterSoutenuDto completerMaster(@AuthenticationPrincipal Compte compte, @PathVariable Long id,
                                            @Valid @RequestBody MasterSoutenuRequest r) {
        return masterService.completerPourChercheur(chercheurService.trouverParCompte(compte), id, r);
    }
}