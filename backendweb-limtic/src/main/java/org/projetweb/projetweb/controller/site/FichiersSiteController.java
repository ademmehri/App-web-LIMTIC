package org.projetweb.projetweb.controller.site;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.service.site.FichierSiteService;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/**
 * Fichiers publics du site (logos, favicon, images, vidéo). Noms aléatoires, donc immuables : mis en
 * cache un an. La politique de sécurité interdit tout script, y compris dans un SVG ouvert seul.
 */
@RestController
@RequiredArgsConstructor
public class FichiersSiteController {

    private final FichierSiteService fichiers;

    @GetMapping("/api/fichiers/{nom:.+}")
    public ResponseEntity<Resource> lire(@PathVariable String nom) {
        return fichiers.lire(nom)
                .map(f -> ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(f.type().mime))
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                        .header("X-Content-Type-Options", "nosniff")
                        .header("Content-Security-Policy", "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox")
                        .header("Cross-Origin-Resource-Policy", "cross-origin")
                        .body(f.ressource()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
