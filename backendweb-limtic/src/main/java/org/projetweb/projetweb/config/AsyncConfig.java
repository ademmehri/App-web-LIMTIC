
package org.projetweb.projetweb.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableAsync
@EnableScheduling // rattrapage de l'indexation par l'IA (IndexationDocumentsEnAttente)
public class AsyncConfig {
}
