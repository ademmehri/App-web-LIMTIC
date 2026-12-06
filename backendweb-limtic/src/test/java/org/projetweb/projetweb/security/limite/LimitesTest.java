package org.projetweb.projetweb.security.limite;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.exception.TropDeTentativesException;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LimitesTest {

    /** Horloge réglable pour avancer dans le temps. */
    static final class Horloge extends Clock {
        Instant maintenant = Instant.parse("2026-11-27T10:00:00Z");
        void avancer(Duration d) { maintenant = maintenant.plus(d); }
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return maintenant; }
    }

    final Horloge horloge = new Horloge();

    @AfterEach
    void nettoyer() {
        SecurityContextHolder.clearContext();
    }

    // ─── Connexion (BUG-35) : 5 échecs par couple IP + e-mail, 30 par IP, en 15 minutes ─────────

    @Test
    void cinqEchecsDuCoupleBloquentCeCoupleSeulementPuisLaFenetreExpire() {
        LimiteurConnexion l = new LimiteurConnexion(5, 30, Duration.ofMinutes(15), horloge);
        for (int i = 0; i < 4; i++) l.echec("L.Haddad@isi.utm.tn", "10.0.0.1");
        assertThatCode(() -> l.verifier("l.haddad@isi.utm.tn", "10.0.0.1")).doesNotThrowAnyException();

        l.echec("l.haddad@isi.utm.tn", "10.0.0.1");
        assertThatThrownBy(() -> l.verifier("l.haddad@isi.utm.tn", "10.0.0.1"))
                .isInstanceOf(TropDeTentativesException.class)
                .satisfies(e -> assertThat(((TropDeTentativesException) e).getAttenteSecondes()).isBetween(1L, 900L));
        // Même IP, autre compte : non bloqué ; même compte, autre IP : non bloqué
        assertThatCode(() -> l.verifier("autre@isi.utm.tn", "10.0.0.1")).doesNotThrowAnyException();
        assertThatCode(() -> l.verifier("l.haddad@isi.utm.tn", "10.0.0.2")).doesNotThrowAnyException();

        horloge.avancer(Duration.ofMinutes(15).plusSeconds(1));
        assertThatCode(() -> l.verifier("l.haddad@isi.utm.tn", "10.0.0.1")).doesNotThrowAnyException();
    }

    @Test
    void trenteEchecsDepuisUneIpBloquentLesNouveauxCouplesPasLesComptesConnus() {
        LimiteurConnexion l = new LimiteurConnexion(5, 30, Duration.ofMinutes(15), horloge);
        l.succes("connu@x.tn", "196.203.12.4");
        for (int i = 0; i < 29; i++) l.echec("compte" + i + "@x.tn", "196.203.12.4");
        assertThatCode(() -> l.verifier("autre@x.tn", "196.203.12.4")).doesNotThrowAnyException();

        l.echec("compte29@x.tn", "196.203.12.4");
        assertThatThrownBy(() -> l.verifier("autre@x.tn", "196.203.12.4"))
                .isInstanceOf(TropDeTentativesException.class);
        // Un compte déjà connecté depuis cette IP n'est pas bloqué par les échecs des autres
        assertThatCode(() -> l.verifier("connu@x.tn", "196.203.12.4")).doesNotThrowAnyException();
        assertThatCode(() -> l.verifier("autre@x.tn", "196.203.12.5")).doesNotThrowAnyException();
    }

    @Test
    void succesRemetLeCoupleAZero() {
        LimiteurConnexion l = new LimiteurConnexion(5, 30, Duration.ofMinutes(15), horloge);
        for (int i = 0; i < 4; i++) l.echec("a@x.tn", "1.1.1.1");
        l.succes("a@x.tn", "1.1.1.1");
        for (int i = 0; i < 4; i++) l.echec("a@x.tn", "1.1.1.1");
        assertThatCode(() -> l.verifier("a@x.tn", "1.1.1.1")).doesNotThrowAnyException();
        l.echec("a@x.tn", "1.1.1.1");
        assertThatThrownBy(() -> l.verifier("a@x.tn", "1.1.1.1")).isInstanceOf(TropDeTentativesException.class);
    }

    @Test
    void fenetreGlissantePurgeLesClesExpirees() {
        FenetreGlissante f = new FenetreGlissante(2, Duration.ofSeconds(10), horloge);
        for (int i = 0; i < 400; i++) f.enregistrer("cle" + i);
        horloge.avancer(Duration.ofSeconds(11));
        for (int i = 0; i < 200; i++) f.enregistrer("neuve");
        assertThat(f.nombreDeCles()).isLessThan(400);
    }

    // ─── Débit de l'IA (/api/ia/**, /api/chat/**) ────────────────────────

    @Test
    void ia429AuDelaDeLaLimiteAvecRetryAfter() throws Exception {
        LimiteDebitIaFilter filtre = new LimiteDebitIaFilter(2, Duration.ofSeconds(60), horloge);

        assertThat(appel(filtre, "/api/ia/analyser", "1.1.1.1").getStatus()).isEqualTo(200);
        assertThat(appel(filtre, "/api/chat/message", "1.1.1.1").getStatus()).isEqualTo(200);
        MockHttpServletResponse refus = appel(filtre, "/api/ia/resumer", "1.1.1.1");

        assertThat(refus.getStatus()).isEqualTo(429);
        assertThat(refus.getHeader("Retry-After")).isNotBlank();
        assertThat(refus.getContentAsString()).contains("TROP_DE_REQUETES");
        assertThat(appel(filtre, "/api/ia/resumer", "2.2.2.2").getStatus()).isEqualTo(200);

        horloge.avancer(Duration.ofSeconds(61));
        assertThat(appel(filtre, "/api/ia/resumer", "1.1.1.1").getStatus()).isEqualTo(200);
    }

    @Test
    void iaLimiteParCompteConnecte() throws Exception {
        LimiteDebitIaFilter filtre = new LimiteDebitIaFilter(1, Duration.ofSeconds(60), horloge);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "l.haddad@isi.utm.tn", null, List.of(new SimpleGrantedAuthority("ROLE_MODERATEUR"))));

        assertThat(appel(filtre, "/api/ia/analyser", "1.1.1.1").getStatus()).isEqualTo(200);
        // même compte, autre adresse : toujours limité
        assertThat(appel(filtre, "/api/ia/analyser", "9.9.9.9").getStatus()).isEqualTo(429);
    }

    @Test
    void autresRoutesNonLimitees() throws Exception {
        LimiteDebitIaFilter filtre = new LimiteDebitIaFilter(1, Duration.ofSeconds(60), horloge);
        for (int i = 0; i < 5; i++) {
            assertThat(appel(filtre, "/api/publications", "1.1.1.1").getStatus()).isEqualTo(200);
        }
    }

    @Test
    void leStatutDeLIaNestPasCompte() throws Exception {
        LimiteDebitIaFilter filtre = new LimiteDebitIaFilter(1, Duration.ofSeconds(60), horloge);
        for (int i = 0; i < 5; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/ia/statut");
            req.setServletPath("/api/ia/statut");
            req.setRemoteAddr("1.1.1.1");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filtre.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }
        assertThat(appel(filtre, "/api/ia/analyser", "1.1.1.1").getStatus()).isEqualTo(200);
    }

    private MockHttpServletResponse appel(LimiteDebitIaFilter filtre, String chemin, String ip) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", chemin);
        req.setServletPath(chemin);
        req.setRemoteAddr(ip);
        MockHttpServletResponse res = new MockHttpServletResponse();
        filtre.doFilter(req, res, new MockFilterChain());
        return res;
    }
}
