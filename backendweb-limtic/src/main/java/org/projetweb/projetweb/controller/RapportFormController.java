package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.RapportFormService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Year;
import java.util.Map;

/** Formulaires propres au rapport : /api/forms/F2 (résumé) et /api/forms/F18 (budget). */
@RestController
@RequestMapping("/api/forms")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE','MODERATEUR')")
public class RapportFormController {

    private final RapportFormService service;

    @GetMapping("/F2")
    public Map<String, Object> resume(@RequestParam(required = false) Integer annee) {
        return service.resume(annee == null ? Year.now().getValue() : annee);
    }

    @PutMapping("/F2")
    public Map<String, Object> enregistrerResume(@RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte moi) {
        return service.enregistrerResume(annee(body), body, moi);
    }

    @GetMapping("/F18")
    public Map<String, Object> budget(@RequestParam(required = false) Integer annee) {
        return service.budget(annee == null ? Year.now().getValue() : annee);
    }

    @PutMapping("/F18")
    public Map<String, Object> enregistrerBudget(@RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte moi) {
        return service.enregistrerBudget(annee(body), body, moi);
    }

    private static int annee(Map<String, Object> body) {
        Object a = body.get("annee");
        return a == null ? Year.now().getValue() : Integer.parseInt(String.valueOf(a));
    }
}
