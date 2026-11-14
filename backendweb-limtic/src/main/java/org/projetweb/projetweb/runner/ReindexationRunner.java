package org.projetweb.projetweb.runner;



import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.IaService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@RequiredArgsConstructor
public class ReindexationRunner implements ApplicationRunner {

    private final PublicationRepository publicationRepository;
    private final IaService             iaService;

    @Value("${app.reindexer-au-demarrage:false}")
    private boolean reindexer;

    @Override
    public void run(ApplicationArguments args) {
        if (!reindexer) return;

        List<Publication> publiees = publicationRepository
                .findByStatut(Publication.StatutPublication.PUBLIEE);

        publiees.forEach(p ->
                iaService.indexerPublication(p.getId(), p.getTitre(), p.getResume())
        );

        System.out.printf("✅ %d publications réindexées avec text-embedding-004%n",
                publiees.size());
    }
}
