package org.projetweb.projetweb.controller;


import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.IADto.AnalyseResponse;
import org.projetweb.projetweb.dto.IADto.ClassificationResponse;
import org.projetweb.projetweb.dto.IADto.ResumerResponse;
import org.projetweb.projetweb.dto.IADto.SemanticSearchResponse;
import org.projetweb.projetweb.service.IaService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import org.projetweb.projetweb.dto.IADto.RecommandationResponse;
import org.projetweb.projetweb.model.Compte;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ia")
@RequiredArgsConstructor
@Slf4j
public class IaController {

    private final IaService iaService;
    private final org.projetweb.projetweb.service.ia.ModeleIa modele;

    /** L'IA locale répond-elle ? (vérifié au plus toutes les 30 s) : l'interface grise les boutons sinon. */
    @GetMapping("/statut")
    public Map<String, Boolean> statut() {
        return Map.of("disponible", modele.disponible());
    }

    // Outils de rédaction : espace membres seulement (le site public n'appelle que la recherche).
    @PostMapping("/analyser")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public ResponseEntity<AnalyseResponse> analyser(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(iaService.analyserTexte(body.get("texte")));
    }

    @PostMapping("/classifier")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public ResponseEntity<ClassificationResponse> classifier(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(iaService.classifierPublication(body.get("texte")));
    }

    @PostMapping("/mots-cles")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public ResponseEntity<List<String>> motsCles(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(iaService.extraireMotsCles(body.get("texte")));
    }

    @GetMapping("/recherche")
    public ResponseEntity<SemanticSearchResponse> recherche(@RequestParam String q) {
        return ResponseEntity.ok(iaService.rechercheSemantique(q));
    }
    @PostMapping("/resumer")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public ResponseEntity<ResumerResponse> resumerRapport(
            @RequestParam Long publicationId) {
        return ResponseEntity.ok(iaService.resumerRapport(publicationId));
    }

    // Pour upload direct d'un PDF
    @PostMapping("/resumer-pdf")
    @PreAuthorize("hasAnyRole('MODERATEUR','ADMIN')")
    public ResponseEntity<ResumerResponse> resumerPdf(
            @RequestParam("fichier") MultipartFile fichier) {
        return ResponseEntity.ok(iaService.resumerPdf(fichier));
    }
    /**
     * GET /api/ia/recommander
     * Recommande des publications selon les domaines d'intérêt du compte connecté.
     */
    @GetMapping("/recommander")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> recommander(
            @AuthenticationPrincipal Compte compte) {

        if (compte == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Utilisateur non authentifié."));
        }

        try {
            RecommandationResponse response = iaService.recommanderPublications(compte);
            return ResponseEntity.ok(response);

        } catch (org.projetweb.projetweb.exception.IaIndisponibleException e) {
            throw e;
        } catch (Exception e) {
            // ✅ Logger l'exception complète
            log.error("❌ Erreur recommandation pour {} : {}",
                    compte.getEmail(), e.getMessage(), e);

            // ✅ Retourner le message réel en dev
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of(
                            "message", e.getMessage(),          // ← message réel
                            "cause",   e.getClass().getSimpleName()  // ← type exception
                    ));
        }
    }
}
