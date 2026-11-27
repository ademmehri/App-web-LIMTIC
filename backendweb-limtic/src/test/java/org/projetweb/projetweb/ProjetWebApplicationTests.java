package org.projetweb.projetweb;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Démarrage complet (PostgreSQL + pgvector, Ollama) : exécuté seulement quand la base locale
 * est configurée (DB_PASSWORD défini). Les autres tests n'ont besoin d'aucun service externe.
 */
@SpringBootTest
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class ProjetWebApplicationTests {

    @Test
    void contextLoads() {
    }

}
