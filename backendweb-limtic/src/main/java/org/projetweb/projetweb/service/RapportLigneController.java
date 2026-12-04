package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Year;
import java.util.Map;

/** Saisie des lignes propres au rapport : /api/forms/F8, /F10 et /F11. */
@RestController
@RequestMapping("/api/forms")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR','GESTIONNAIRE','MODERATEUR')")
public class RapportLigneController {

    private final RapportLigneService service;

    @PostMapping("/{code:F8|F10|F11}")
    public Map<String, Object> creer(@PathVariable String code, @RequestBody Map<String, Object> body,
                                     @AuthenticationPrincipal Compte moi) {
        Object a = body.get("annee");
        return service.creer(code, a == null ? Year.now().getValue() : Integer.parseInt(String.valueOf(a)), body, moi);
    }

    @PutMapping("/{code:F8|F10|F11}/{id}")
    public Map<String, Object> modifier(@PathVariable String code, @PathVariable String id,
                                        @RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte moi) {
        return service.modifier(code, numero(id), body, moi);
    }

    @DeleteMapping("/{code:F8|F10|F11}/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable String code, @PathVariable String id,
                                          @RequestParam(required = false) Integer annee,
                                          @AuthenticationPrincipal Compte moi) {
        service.supprimer(code, numero(id), moi);
        return ResponseEntity.noContent().build();
    }

    /** Accepte « 12 » comme « rapport:12 » (identifiant tel que le renvoie la liste des lignes). */
    private static Long numero(String id) {
        try {
            return Long.valueOf(id.contains(":") ? id.substring(id.indexOf(':') + 1) : id);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Identifiant de ligne invalide.");
        }
    }
}
