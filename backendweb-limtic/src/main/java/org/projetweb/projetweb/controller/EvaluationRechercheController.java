package org.projetweb.projetweb.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.DocumentDto.*;
import org.projetweb.projetweb.service.EvaluationRechercheService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/search/evaluation")
@RequiredArgsConstructor
public class EvaluationRechercheController {
    private final EvaluationRechercheService service;

    @PostMapping
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN', 'DIRECTEUR')")
    public EvaluationResponse evaluer(@Valid @RequestBody EvaluationRequest request) {
        return service.evaluer(request);
    }
}
