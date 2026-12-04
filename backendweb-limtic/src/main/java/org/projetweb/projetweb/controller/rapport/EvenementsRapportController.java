package org.projetweb.projetweb.controller.rapport;

import org.projetweb.projetweb.service.rapport.JournalCampagneService;
import org.projetweb.projetweb.service.rapport.JournalCampagneService.EvenementRapport;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Activité récente de la campagne pour le tableau de bord du rapport (BUG-31). Administration et direction. */
@RestController
@RequestMapping("/api/report/{year}")
public class EvenementsRapportController {

    private final JournalCampagneService journal;

    public EvenementsRapportController(JournalCampagneService journal) {
        this.journal = journal;
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/events")
    public List<EvenementRapport> evenements(@PathVariable int year) {
        return journal.evenements(year);
    }
}
