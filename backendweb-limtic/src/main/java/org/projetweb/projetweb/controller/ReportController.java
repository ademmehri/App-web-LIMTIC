package org.projetweb.projetweb.controller;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.AuditService;
import org.projetweb.projetweb.service.ReportService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/report")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE','MODERATEUR')")
public class ReportController {

    private final ReportService service;
    private final AuditService audit;

    // ─── Campagnes ─────────────────────────────────────────────────────────
    @GetMapping("/campaigns")
    public List<Map<String, Object>> campagnes() {
        return service.lister();
    }

    @PostMapping("/campaigns")
    public Map<String, Object> creer(@RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte moi) {
        Object a = body.get("annee");
        if (a == null) throw new IllegalArgumentException("L'année est obligatoire.");
        return service.creer(Integer.parseInt(String.valueOf(a)), moi);
    }

    @GetMapping("/campaigns/{annee}")
    public Map<String, Object> campagne(@PathVariable int annee) {
        return service.detail(annee);
    }

    @PatchMapping("/campaigns/{annee}/status")
    public Map<String, Object> statut(@PathVariable int annee, @RequestBody Map<String, Object> body,
                                      @AuthenticationPrincipal Compte moi) {
        return service.changerStatut(annee, String.valueOf(body.get("statut")),
                body.get("motif") == null ? null : String.valueOf(body.get("motif")),
                Boolean.TRUE.equals(body.get("force")), moi);
    }

    @GetMapping("/campaigns/{annee}/transition-checks")
    public List<Map<String, Object>> conditions(@PathVariable int annee) {
        return service.conditionsDePassage(annee);
    }

    @PutMapping("/campaigns/{annee}/settings")
    public Map<String, Object> parametres(@PathVariable int annee, @RequestBody ReportService.SettingsReq req,
                                          @AuthenticationPrincipal Compte moi) {
        return service.parametres(annee, req, moi);
    }

    @PostMapping("/campaigns/{annee}/carry-over")
    public Map<String, Object> reprise(@PathVariable int annee, @RequestBody(required = false) Map<String, Object> body,
                                       @AuthenticationPrincipal Compte moi) {
        boolean apercu = body == null || !Boolean.FALSE.equals(body.get("apercu"));
        return service.reprise(annee, apercu, moi);
    }

    // ─── Avancement ────────────────────────────────────────────────────────
    @GetMapping("/{annee}/progress")
    public Map<String, Object> avancement(@PathVariable int annee, @AuthenticationPrincipal Compte moi) {
        return service.avancement(annee, moi);
    }

    @PatchMapping("/{annee}/sections/{code}")
    public Map<String, Object> neant(@PathVariable int annee, @PathVariable String code,
                                     @RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte moi) {
        return service.marquerNeant(annee, code, Boolean.TRUE.equals(body.get("neant")),
                body.get("motif") == null ? null : String.valueOf(body.get("motif")), moi);
    }

    @GetMapping("/{annee}/checks")
    public Map<String, Object> controles(@PathVariable int annee) {
        return service.controles(annee);
    }

    @GetMapping("/{annee}/activity")
    public List<Map<String, Object>> activite(@PathVariable int annee) {
        return service.activite(annee);
    }

    @GetMapping("/{annee}/summary")
    public Map<String, Object> recapitulatif(@PathVariable int annee,
                                             @RequestParam(defaultValue = "false") boolean detail) {
        return service.recapitulatif(annee, detail);
    }

    @GetMapping("/{annee}/alerts")
    public List<Map<String, Object>> alertes(@PathVariable int annee) {
        return service.alertes(annee);
    }

    @GetMapping("/{annee}/my-tasks")
    public List<Map<String, Object>> mesTaches(@PathVariable int annee, @AuthenticationPrincipal Compte moi) {
        return service.mesTaches(annee, moi);
    }

    @GetMapping("/{annee}/tasks")
    public List<Map<String, Object>> taches(@PathVariable int annee,
                                            @RequestParam(required = false) String role,
                                            @AuthenticationPrincipal Compte moi) {
        return service.taches(annee, "chercheur".equals(role), moi);
    }

    @GetMapping("/{annee}/events")
    public List<Map<String, Object>> evenements(@PathVariable int annee) {
        return service.evenements(annee);
    }

    @PostMapping("/{annee}/reminders")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE')")
    public Map<String, Object> relances(@PathVariable int annee, @RequestBody Map<String, Object> body,
                                        @AuthenticationPrincipal Compte moi) {
        Object dest = body.get("destinataires");
        int n = dest instanceof List<?> l ? l.size() : 0;
        audit.enregistrer(moi, "MODIFICATION", "RAPPORT", null, "Relance envoyée à " + n + " destinataire(s) (" + annee + ")", null);
        return Map.of("envoyes", n);
    }

    // ─── Lignes ────────────────────────────────────────────────────────────
    @GetMapping("/{annee}/records")
    public Map<String, Object> lignes(@PathVariable int annee, @RequestParam(defaultValue = "false") boolean mine,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "1000") int size,
                                      @AuthenticationPrincipal Compte moi) {
        return service.page(annee, mine, page, Math.min(Math.max(size, 1), 5000), moi);
    }

    @PatchMapping("/{annee}/records/{id}/status")
    public Map<String, Object> etat(@PathVariable int annee, @PathVariable String id,
                                    @RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte moi) {
        return service.changerEtat(annee, id, String.valueOf(body.get("etat")),
                body.get("motif") == null ? null : String.valueOf(body.get("motif")), moi);
    }

    @PostMapping("/{annee}/records/bulk-validate")
    public Map<String, Object> validerEnLot(@PathVariable int annee, @RequestBody Map<String, Object> body,
                                            @AuthenticationPrincipal Compte moi) {
        return service.validerEnLot(annee, ids(body), moi);
    }

    @PostMapping("/{annee}/records/bulk-status")
    public Map<String, Object> traiterEnLot(@PathVariable int annee, @RequestBody Map<String, Object> body,
                                            @AuthenticationPrincipal Compte moi) {
        return service.traiterEnLot(annee, ids(body), String.valueOf(body.get("etat")),
                body.get("motif") == null ? null : String.valueOf(body.get("motif")), moi);
    }

    private static List<String> ids(Map<String, Object> body) {
        Object o = body.get("ids");
        if (!(o instanceof List<?> l)) return List.of();
        return l.stream().map(String::valueOf).toList();
    }
}