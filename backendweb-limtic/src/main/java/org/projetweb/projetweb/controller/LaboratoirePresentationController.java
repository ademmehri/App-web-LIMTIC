package org.projetweb.projetweb.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.service.LaboratoirePresentationService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequiredArgsConstructor
public class LaboratoirePresentationController {

    private final LaboratoirePresentationService service;
    private final ObjectMapper mapper;

    @GetMapping("/api/laboratoire/presentation")
    public ResponseEntity<Map<String, Object>> publique() {
        return ResponseEntity.ok(service.lire(false));
    }

    @GetMapping("/api/admin/laboratoire/presentation")
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> admin() {
        return ResponseEntity.ok(service.lire(true));
    }

    /** Multipart : partie "donnees" (JSON). Les fichiers joints ne sont pas encore enregistrés. */
    @PutMapping(value = "/api/admin/laboratoire/presentation", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> enregistrer(
            @RequestPart("donnees") String donnees, @AuthenticationPrincipal Compte compte) throws Exception {
        Map<String, Object> m = mapper.readValue(donnees, new TypeReference<Map<String, Object>>() {});
        return ResponseEntity.ok(service.enregistrer(m, compte));
    }

    @PutMapping(value = "/api/admin/laboratoire/presentation", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN','DIRECTEUR')")
    public ResponseEntity<Map<String, Object>> enregistrerJson(
            @RequestBody Map<String, Object> body, @AuthenticationPrincipal Compte compte) {
        return ResponseEntity.ok(service.enregistrer(body, compte));
    }
}
