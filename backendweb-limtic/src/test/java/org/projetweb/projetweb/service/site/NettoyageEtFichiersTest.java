package org.projetweb.projetweb.service.site;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.projetweb.projetweb.service.site.FichierSiteService.TypeFichier;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NettoyageEtFichiersTest {

    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D};
    static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10};

    // ── HTML ────────────────────────────────────────────────────────

    @Test
    void pageLegaleGardeLaListeBlancheEtLesLiensRelatifs() {
        String propre = NettoyageHtml.pageLegale("""
                <h2 onclick="x()">Données</h2><p>[[donnees]]</p><script>alert(1)</script>
                <p><a href="/credits">Crédits</a> <a href="javascript:alert(1)">piège</a>
                <img src="https://ex.tn/a.png" onerror="x()" alt="a"><iframe src="https://ex.tn"></iframe></p>
                """);
        assertThat(propre).contains("<h2>Données</h2>", "[[donnees]]", "<a href=\"/credits\">Crédits</a>",
                "<img src=\"https://ex.tn/a.png\" alt=\"a\">");
        assertThat(propre).doesNotContain("script", "onclick", "onerror", "javascript", "iframe");
    }

    @Test
    void motDuDirecteurSansTitreNiImage() {
        String propre = NettoyageHtml.motDirecteur("<h2>Titre</h2><p><strong>Bienvenue</strong></p><img src=x>");
        assertThat(propre).isEqualTo("Titre<p><strong>Bienvenue</strong></p>");
    }

    @Test
    void svgNettoye() {
        String propre = NettoyageHtml.svg("""
                <?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]>
                <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)">
                  <script>alert(2)</script><foreignObject><div>x</div></foreignObject>
                  <a xlink:href="javascript:alert(3)"><rect width="10" height="10" fill="#c00"/></a>
                  <use href="#forme"/><image href="https://evil.tn/p.png"/>
                  <set attributeName="href" to="javascript:alert(4)"/>
                </svg>
                """);
        assertThat(propre).contains("<svg", "<rect", "href=\"#forme\"");
        assertThat(propre).doesNotContain("onload", "script", "foreignObject", "javascript", "evil.tn", "ENTITY", "<set");
    }

    @Test
    void unFichierQuiNestPasUnSvgEstRefuse() {
        assertThat(NettoyageHtml.svg("<html><body>x</body></html>")).isNull();
    }

    // ── Fichiers ────────────────────────────────────────────────────

    @Test
    void typeReconnuAuContenu() {
        assertThat(FichierSiteService.detecter(PNG, false)).isEqualTo(TypeFichier.PNG);
        assertThat(FichierSiteService.detecter(JPEG, false)).isEqualTo(TypeFichier.JPEG);
        assertThat(FichierSiteService.detecter("<svg/>".getBytes(), false)).isNull();
        assertThat(FichierSiteService.detecter("<svg/>".getBytes(), true)).isEqualTo(TypeFichier.SVG);
        assertThat(FichierSiteService.detecter("MZ exécutable".getBytes(), true)).isNull();
    }

    @Test
    void enregistrementControleTypeEtTaille(@TempDir Path dossier) throws Exception {
        FichierSiteService s = new FichierSiteService(dossier.toString(), "http://api.limtic.tn/");

        // un JPEG renommé en .png est reconnu comme JPEG, donc refusé pour un favicon PNG/ICO
        MockMultipartFile fauxPng = new MockMultipartFile("fichier", "logo.png", "image/png", JPEG);
        assertThatThrownBy(() -> s.enregistrer(fauxPng, Set.of(TypeFichier.PNG, TypeFichier.ICO), 1024, "Favicon"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("format refusé");

        MockMultipartFile gros = new MockMultipartFile("fichier", "a.png", "image/png", new byte[2048]);
        assertThatThrownBy(() -> s.enregistrer(gros, Set.of(TypeFichier.PNG), 1024, "Logo"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("1 Ko au plus");

        String url = s.enregistrer(new MockMultipartFile("fichier", "../../x.exe", "text/plain", PNG),
                Set.of(TypeFichier.PNG), 1024, "Logo");
        assertThat(url).matches("http://api\\.limtic\\.tn/api/fichiers/[0-9a-f]{32}\\.png");
        assertThat(s.estLocal(url)).isTrue();
        assertThat(s.lire(url.substring(url.lastIndexOf('/') + 1))).isPresent();

        s.supprimer(url);
        try (var fichiers = Files.list(dossier)) {
            assertThat(fichiers).isEmpty();
        }
    }

    @Test
    void svgEnregistreNettoye(@TempDir Path dossier) throws Exception {
        FichierSiteService s = new FichierSiteService(dossier.toString(), "http://localhost:8080");
        String url = s.enregistrer(new MockMultipartFile("fichier", "logo.svg", "image/svg+xml",
                        "<svg xmlns=\"http://www.w3.org/2000/svg\" onload=\"alert(1)\"><circle r=\"4\"/></svg>"
                                .getBytes(StandardCharsets.UTF_8)),
                Set.of(TypeFichier.SVG, TypeFichier.PNG), 2048, "Logo");
        String contenu = Files.readString(dossier.resolve(url.substring(url.lastIndexOf('/') + 1)));
        assertThat(contenu).contains("<circle").doesNotContain("onload");
    }

    @Test
    void adressesAcceptees(@TempDir Path dossier) {
        FichierSiteService s = new FichierSiteService(dossier.toString(), "http://localhost:8080");
        assertThat(s.verifierUrl("https://www.isi.rnu.tn/photo.jpg", "Photo")).isNotNull();
        assertThat(s.verifierUrl("assets/images/hero/labo.jpg", "Photo")).isNotNull();
        assertThat(s.verifierUrl(" ", "Photo")).isNull();
        for (String refusee : new String[]{"javascript:alert(1)", "data:image/png;base64,AAA", "http://ex.tn/a.png",
                "assets/../../etc/passwd", "/etc/passwd"}) {
            assertThatThrownBy(() -> s.verifierUrl(refusee, "Photo")).isInstanceOf(IllegalArgumentException.class);
        }
        assertThat(s.lire("../application.properties")).isEmpty();
    }
}
