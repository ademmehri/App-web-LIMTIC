package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.ChercheurListeDto;
import org.projetweb.projetweb.service.MembrePublicService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Listes de l'espace membres (administration, direction, chercheurs). Contrairement à {@code /api/public},
 * elles incluent les fiches pas encore validées.
 */
@RestController
@RequestMapping("/api/membres")
@PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
@RequiredArgsConstructor
public class MembresLaboController {

    private final MembrePublicService membres;

    /** Chercheurs proposés comme directeur de thèse, encadrant, auteur ou intervenant. */
    @GetMapping("/chercheurs")
    public List<ChercheurListeDto> chercheurs() {
        return membres.listerChercheursDuLabo();
    }
}
