package org.projetweb.projetweb.controller.site;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.SiteDtos.StatistiquesPubliquesDto;
import org.projetweb.projetweb.service.site.StatistiquesPubliquesService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class StatistiquesPubliquesController {

    private final StatistiquesPubliquesService service;

    /** Chiffres clés de l'accueil ; {@code null} = donnée non disponible. */
    @GetMapping("/api/public/stats")
    public StatistiquesPubliquesDto stats() {
        return service.calculer();
    }
}
