package org.projetweb.projetweb.runner;



import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.IndexationPublications;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@RequiredArgsConstructor
public class ReindexationRunner implements ApplicationRunner {

    private final PublicationRepository publicationRepository;
    private final IndexationPublications indexation;

    @Value("${app.reindexer-au-demarrage:false}")
    private boolean reindexer;

    @Override
    @Transactional(readOnly = true)
    public void run(ApplicationArguments args) {
        if (!reindexer) return;

        List<Publication> publiees = publicationRepository
                .findByStatut(Publication.StatutPublication.PUBLIEE);

        // Même texte indexé qu'à la validation (titre, support, auteurs, axes, mots-clés, résumé)
        publiees.forEach(indexation::indexer);

        System.out.printf("✅ %d publications réindexées%n", publiees.size());
    }
}
