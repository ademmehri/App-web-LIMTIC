package org.projetweb.projetweb.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.function.Function;

/**
 * Vérifie au démarrage, avant toute connexion à la base, que les secrets obligatoires sont fournis
 * par l'environnement et bien formés. En cas de manque, le démarrage échoue avec un message
 * listant les variables à définir (modèle : backendweb-limtic/.env.example).
 * Enregistré dans META-INF/spring.factories.
 */
public class VerificationSecretsEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    /** Mettre à false uniquement pour un outil qui n'a besoin d'aucun secret. */
    static final String DESACTIVATION = "app.securite.verifier-secrets";

    record Secret(String propriete, String variable, Function<String, String> controle) {}

    static final List<Secret> SECRETS = List.of(
            new Secret("spring.datasource.password", "DB_PASSWORD", v -> null),
            new Secret("application.jwt.secret", "JWT_SECRET",
                    VerificationSecretsEnvironmentPostProcessor::controlerSecretJwt),
            new Secret("application.cin.key", "CIN_KEY", v ->
                    v.getBytes(StandardCharsets.UTF_8).length == 32 && v.chars().allMatch(c -> c < 128)
                            ? null : "exactement 32 caractères ASCII attendus"),
            new Secret("captcha.altcha.hmac-key", "ALTCHA_HMAC_KEY", v ->
                    v.getBytes(StandardCharsets.UTF_8).length >= 16 ? null : "au moins 16 caractères attendus")
    );

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication application) {
        if ("false".equalsIgnoreCase(env.getProperty(DESACTIVATION, "true"))) return;
        List<String> problemes = verifier(env);
        if (!problemes.isEmpty()) {
            throw new IllegalStateException("""
                    Configuration incomplète : le serveur ne peut pas démarrer.
                    %s
                    Définissez ces variables d'environnement avant le lancement (modèle : backendweb-limtic/.env.example)."""
                    .formatted(String.join("\n", problemes)));
        }
    }

    static List<String> verifier(ConfigurableEnvironment env) {
        List<String> problemes = new ArrayList<>();
        for (Secret s : SECRETS) {
            String valeur = lire(env, s.propriete());
            if (valeur == null || valeur.isBlank()) {
                problemes.add("  - " + s.variable() + " : manquante");
                continue;
            }
            String erreur = s.controle().apply(valeur.trim());
            if (erreur != null) problemes.add("  - " + s.variable() + " : " + erreur);
        }
        return problemes;
    }

    /** Valeur résolue, ou null si un ${VARIABLE} n'est pas défini. */
    private static String lire(ConfigurableEnvironment env, String propriete) {
        try {
            return env.getProperty(propriete);
        } catch (IllegalArgumentException placeholderNonResolu) {
            return null;
        }
    }

    static String controlerSecretJwt(String valeur) {
        try {
            byte[] cle = Base64.getDecoder().decode(valeur);
            return cle.length >= 32 ? null : "au moins 32 octets encodés en Base64 attendus (256 bits)";
        } catch (IllegalArgumentException e) {
            return "doit être encodé en Base64 (ex. : openssl rand -base64 48)";
        }
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE; // après le chargement des fichiers application*.properties
    }
}
