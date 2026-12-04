package org.projetweb.projetweb.controller.rapport;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.DetailControles;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.IgnoreRequest;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.Recapitulatif;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.*;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.rapport.RapportService;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Rubriques et lignes d'une année (Y-17, Y-18, Y-19). Un chercheur ne reçoit que ses lignes, quel que soit
 * {@code mine} ; validation, rejet, lots, file de validation, « Néant », points d'attention et activité :
 * administrateur et directeur.
 */
@RestController
@RequestMapping("/api/report/{year:\\d{4}}")
@PreAuthorize("hasAnyRole('ADMIN','MODERATEUR')")
@RequiredArgsConstructor
public class RapportController {

    private final RapportService rapport;
    private final RecapitulatifService recapitulatif;

    @GetMapping({"/sections", "/progress"})
    public ProgressionRapport sections(@PathVariable int year, @AuthenticationPrincipal Compte compte) {
        return rapport.progression(year, compte);
    }

    @GetMapping("/sections/{code}/records")
    public List<Ligne> lignes(@PathVariable int year, @PathVariable String code,
                              @RequestParam(defaultValue = "false") boolean mine,
                              @AuthenticationPrincipal Compte compte) {
        return rapport.lignesRubrique(year, code, mine, compte);
    }

    /** { neant, motif? } ; refusé si la rubrique contient des lignes. */
    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/sections/{code}")
    public ProgressionRapport neant(@PathVariable int year, @PathVariable String code,
                                    @Valid @RequestBody NeantRequest r, @AuthenticationPrincipal Compte compte) {
        return rapport.marquerNeant(year, code, r, compte);
    }

    @GetMapping("/records")
    public Page<Enregistrement> enregistrements(@PathVariable int year,
                                                @RequestParam(defaultValue = "false") boolean mine,
                                                @RequestParam(required = false) String etat,
                                                @RequestParam(required = false) String rubrique,
                                                @RequestParam(required = false) String auteur,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "1000") int size,
                                                @AuthenticationPrincipal Compte compte) {
        return rapport.enregistrements(year, mine, etat, rubrique, auteur, page, size, compte);
    }

    @GetMapping("/records/{id}")
    public DetailLigne detail(@PathVariable int year, @PathVariable String id, @AuthenticationPrincipal Compte compte) {
        return rapport.detail(year, id, compte);
    }

    @GetMapping("/records/{id}/history")
    public List<Evenement> historique(@PathVariable int year, @PathVariable String id,
                                      @AuthenticationPrincipal Compte compte) {
        return rapport.historique(year, id, compte);
    }

    /** { etat: BROUILLON | SOUMIS | VALIDE | REJETE, motif? } ; motif obligatoire pour un rejet. */
    @PatchMapping("/records/{id}/status")
    public Ligne etat(@PathVariable int year, @PathVariable String id, @Valid @RequestBody ChangementEtatRequest r,
                      @AuthenticationPrincipal Compte compte) {
        return rapport.changerEtat(year, id, r.etat(), r.motif(), compte);
    }

    /** { ids, etat: VALIDE | REJETE, motif? } → { traites, erreurs } */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/records/bulk-status")
    public LotResultat lot(@PathVariable int year, @Valid @RequestBody LotRequest r,
                           @AuthenticationPrincipal Compte compte) {
        return rapport.changerEtatLot(year, r, compte);
    }

    /** Ancien format de l'écran « Campagne » : { ids } → { valides, erreurs }. */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/records/bulk-validate")
    public Map<String, Object> validerLot(@PathVariable int year, @RequestBody Map<String, List<String>> corps,
                                          @AuthenticationPrincipal Compte compte) {
        LotResultat r = rapport.changerEtatLot(year, new LotRequest(corps.getOrDefault("ids", List.of()), "VALIDE", null), compte);
        return Map.of("valides", r.traites(), "erreurs", r.erreurs());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/validation-queue")
    public Page<Ligne> file(@PathVariable int year,
                            @RequestParam(defaultValue = "a-valider") String onglet,
                            @RequestParam(required = false) String rubrique,
                            @RequestParam(required = false) String auteur,
                            @RequestParam(required = false) String axe,
                            @RequestParam(required = false) String q,
                            @RequestParam(defaultValue = "0") int page,
                            @RequestParam(defaultValue = "100") int size,
                            @AuthenticationPrincipal Compte compte) {
        return rapport.fileValidation(year, onglet, rubrique, auteur, axe, q, page, size, compte);
    }

    /** File de travail ligne par ligne ; le rôle est celui du compte connecté (le paramètre « role » est ignoré). */
    @GetMapping("/tasks")
    public List<TacheLigne> taches(@PathVariable int year, @AuthenticationPrincipal Compte compte) {
        return rapport.taches(year, compte);
    }

    @GetMapping("/my-tasks")
    public List<TacheCampagne> mesTaches(@PathVariable int year, @AuthenticationPrincipal Compte compte) {
        return rapport.mesTaches(year, compte);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/alerts")
    public List<PointAttention> alertes(@PathVariable int year) {
        return rapport.pointsAttention(year);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/activity")
    public List<Semaine> activite(@PathVariable int year) {
        return rapport.activite(year);
    }

    /**
     * Contrôles : résultat de chaque règle par rubrique, éléments concernés et compteurs ({@code bloquants},
     * {@code avertissements}, format ReportChecks du tableau de bord). Même réponse pour /checks/details.
     */
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping({"/checks", "/checks/details"})
    public DetailControles controles(@PathVariable int year) {
        return rapport.controles(year);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/checks/run")
    public DetailControles relancer(@PathVariable int year, @AuthenticationPrincipal Compte compte) {
        return rapport.relancerControles(year, compte);
    }

    /** { motif } (10 caractères au moins) ; { motif: null } rétablit ; avertissements seulement. */
    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/checks/{id}/ignore")
    public DetailControles ignorer(@PathVariable int year, @PathVariable String id, @Valid @RequestBody IgnoreRequest r,
                                   @AuthenticationPrincipal Compte compte) {
        return rapport.ignorerControle(year, id, r.motif(), compte);
    }

    /** Récapitulatif I-1 à III-3 : valeur, N-1, règle de calcul et éléments comptés (lignes validées seulement). */
    @GetMapping("/summary")
    public Recapitulatif recapitulatif(@PathVariable int year, @AuthenticationPrincipal Compte compte) {
        Recapitulatif r = recapitulatif.recapitulatif(year);
        if (RapportService.staff(compte)) return r;
        // Un chercheur voit les chiffres, pas la liste des lignes des autres membres.
        return new Recapitulatif(r.annee(), r.source(), r.calculeLe(), r.valeurs(), r.precedent(),
                r.lignes().stream().map(l -> new org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.LigneRecap(
                        l.code(), l.partie(), l.intitule(), l.cle(), l.section(), l.regle(), l.valeur(), l.precedent(),
                        List.of())).toList(), r.axes());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/summary/export")
    public ResponseEntity<byte[]> exporter(@PathVariable int year, @RequestParam(defaultValue = "csv") String format) {
        RecapitulatifService.Fichier f = recapitulatif.exporter(year, format);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.nom()).build().toString())
                .contentType(MediaType.parseMediaType(f.type()))
                .body(f.contenu());
    }
}
