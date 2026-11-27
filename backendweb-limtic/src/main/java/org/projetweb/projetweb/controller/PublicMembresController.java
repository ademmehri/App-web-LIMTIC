package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.service.MembrePublicService;
import org.springframework.web.bind.annotation.*;
import org.projetweb.projetweb.model.enums.Corps;

import java.util.List;

@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicMembresController {

    private final MembrePublicService membrePublicService;

    @GetMapping("/chercheurs")
    public List<ChercheurListeDto> chercheurs(
            @RequestParam(required = false) Long axeId,
            @RequestParam(required = false) String grade,
            @RequestParam(required = false) StatutChercheur statut,
            @RequestParam(required = false) Corps corps) {
        return membrePublicService.listerChercheurs(axeId, grade, statut, corps);
    }

    @GetMapping("/chercheurs/{id}")
    public ChercheurDetailDto chercheur(@PathVariable Long id) {
        return membrePublicService.detailChercheur(id);
    }

    @GetMapping("/directeur")
    public ChercheurDetailDto directeur() {
        return membrePublicService.directeur();
    }

    @GetMapping("/doctorants")
    public List<DoctorantPublicDto> doctorants(
            @RequestParam(required = false) Long directeurId,
            @RequestParam(required = false) Long axeId,
            @RequestParam(required = false) Integer annee,
            @RequestParam(required = false) StatutDoctorant statut) {
        return membrePublicService.listerDoctorants(directeurId, axeId, annee, statut);
    }

    @GetMapping("/masteriens")
    public List<MasterienPublicDto> masteriens(
            @RequestParam(required = false) Long encadrantId,
            @RequestParam(required = false) String promotion,
            @RequestParam(required = false) StatutMasterien statut) {
        return membrePublicService.listerMasteriens(encadrantId, promotion, statut);
    }

    @GetMapping("/axes")
    public List<AxeDetailDto> axes() {
        return membrePublicService.listerAxes();
    }

    @GetMapping("/axes/{id}")
    public AxeDetailDto axe(@PathVariable Long id) {
        return membrePublicService.axe(id);
    }
}