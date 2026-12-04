package org.projetweb.projetweb.service.ModeratorService;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Captcha ALTCHA : défi signé, solution vérifiée, expiration, rejeu refusé (BUG-14). */
class CaptchaServiceTest {

    final ObjectMapper mapper = new ObjectMapper();
    final Instant t0 = Instant.parse("2026-12-04T10:00:00Z");

    CaptchaService service(Clock c) {
        return new CaptchaService("cle-hmac-de-test-altcha", 2000, 300, mapper, c);
    }

    String resoudre(Map<String, Object> d) throws Exception {
        String sel = (String) d.get("salt");
        for (long n = 0; n <= (long) d.get("maxnumber"); n++) {
            if (CaptchaService.sha256(sel + n).equals(d.get("challenge"))) {
                Map<String, Object> p = Map.of("algorithm", d.get("algorithm"), "challenge", d.get("challenge"),
                        "number", n, "salt", sel, "signature", d.get("signature"));
                return Base64.getEncoder().encodeToString(mapper.writeValueAsString(p).getBytes(StandardCharsets.UTF_8));
            }
        }
        throw new IllegalStateException("sans solution");
    }

    @Test
    void solution_valide_acceptee_une_seule_fois() throws Exception {
        CaptchaService s = service(Clock.fixed(t0, ZoneOffset.UTC));
        String jeton = resoudre(s.creerDefi());
        assertThat(s.verifierToken(jeton)).isTrue();
        assertThat(s.verifierToken(jeton)).as("rejeu").isFalse();
    }

    @Test
    void jetons_invalides_refuses() throws Exception {
        CaptchaService s = service(Clock.fixed(t0, ZoneOffset.UTC));
        assertThat(s.verifierToken(null)).isFalse();
        assertThat(s.verifierToken("dev-token")).isFalse();
        Map<String, Object> d = s.creerDefi();
        String autreCle = new CaptchaService("une-autre-cle-hmac-altcha", 2000, 300, mapper, Clock.fixed(t0, ZoneOffset.UTC))
                .creerDefi().get("signature").toString();
        String jeton = resoudre(Map.of("algorithm", "SHA-256", "challenge", d.get("challenge"), "maxnumber", d.get("maxnumber"),
                "salt", d.get("salt"), "signature", autreCle));
        assertThat(s.verifierToken(jeton)).as("signature d'une autre clé").isFalse();
    }

    @Test
    void defi_expire_refuse() throws Exception {
        Map<String, Object> d = service(Clock.fixed(t0, ZoneOffset.UTC)).creerDefi();
        CaptchaService plusTard = service(Clock.fixed(t0.plus(Duration.ofMinutes(6)), ZoneOffset.UTC));
        assertThat(plusTard.verifierToken(resoudre(d))).isFalse();
    }
}
