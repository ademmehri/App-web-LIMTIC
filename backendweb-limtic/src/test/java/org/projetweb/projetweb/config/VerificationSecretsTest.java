package org.projetweb.projetweb.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class VerificationSecretsTest {

    final VerificationSecretsEnvironmentPostProcessor verif = new VerificationSecretsEnvironmentPostProcessor();

    /** Valeurs factices valides. */
    static MockEnvironment complet() {
        return new MockEnvironment()
                .withProperty("spring.datasource.password", "factice")
                .withProperty("application.jwt.secret", "ZmFjdGljZS1zZWNyZXQtand0LXBvdXItbGVzLXRlc3RzLXVuaXF1ZW1lbnQtMDAwMDA=")
                .withProperty("application.cin.key", "cle-cin-factice-tests-32-octets!")
                .withProperty("captcha.turnstile.secret-key", "1x0000000000000000000000000000000AA");
    }

    @Test
    void configurationCompleteAcceptee() {
        assertThatCode(() -> verif.postProcessEnvironment(complet(), null)).doesNotThrowAnyException();
    }

    @Test
    void variablesNonDefiniesListeesDansLeMessage() {
        MockEnvironment env = complet()
                .withProperty("spring.datasource.password", "${DB_PASSWORD}")   // variable absente
                .withProperty("application.jwt.secret", "");

        assertThatThrownBy(() -> verif.postProcessEnvironment(env, null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DB_PASSWORD : manquante")
                .hasMessageContaining("JWT_SECRET : manquante")
                .hasMessageContaining(".env.example")
                .satisfies(e -> assertThat(e.getMessage()).doesNotContain("CIN_KEY"));
    }

    @Test
    void secretJwtTropCourtOuNonBase64Refuse() {
        assertThat(VerificationSecretsEnvironmentPostProcessor.controlerSecretJwt("c2VjcmV0")).contains("32 octets");
        assertThat(VerificationSecretsEnvironmentPostProcessor.controlerSecretJwt("pas du base64 !")).contains("Base64");
    }

    @Test
    void cleCinDeMauvaiseLongueurRefusee() {
        MockEnvironment env = complet().withProperty("application.cin.key", "trop-courte");
        assertThatThrownBy(() -> verif.postProcessEnvironment(env, null))
                .hasMessageContaining("CIN_KEY : exactement 32 caractères ASCII");
    }

    @Test
    void valeursJamaisRecopieesDansLeMessage() {
        MockEnvironment env = complet().withProperty("application.cin.key", "valeur-secrete-de-test");
        assertThatThrownBy(() -> verif.postProcessEnvironment(env, null))
                .satisfies(e -> assertThat(e.getMessage()).doesNotContain("valeur-secrete-de-test"));
    }
}
