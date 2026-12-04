package org.projetweb.projetweb.service;

import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.Publication;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Index pgvector des publications validées (recommandations, recherche par le sens) : texte indexé = titre,
 * support, auteurs, axes, mots-clés et résumé. Appelé après la validation et retiré au rejet, à la modification
 * ou à la suppression ; exécuté après la validation de la transaction. Sans Ollama, l'opération est seulement
 * journalisée : la validation reste acquise.
 */
@Component
@Slf4j
public class IndexationPublications {

    private final IaService ia;

    public IndexationPublications(@Lazy IaService ia) {
        this.ia = ia;
    }

    public void indexer(Publication p) {
        Long id = p.getId();
        String titre = p.getTitre();
        String texte = texte(p);
        apresValidation(() -> ia.indexerPublication(id, titre, texte), "indexée", id);
    }

    public void retirer(Long id) {
        if (id == null) return;
        apresValidation(() -> ia.retirerPublication(id), "retirée de l'index", id);
    }

    static String texte(Publication p) {
        List<String> parts = new ArrayList<>();
        String venue = PublicationDetailsService.venue(p);
        if (venue != null) parts.add(venue);
        String auteurs = PublicationDetailsService.auteursTexte(p);
        if (auteurs != null) parts.add(auteurs);
        if (!p.getAxes().isEmpty()) parts.add(p.getAxes().stream().map(Domaine::getNom).collect(Collectors.joining(", ")));
        if (!p.getMotsCles().isEmpty()) parts.add(String.join(", ", p.getMotsCles()));
        if (p.getResume() != null) parts.add(p.getResume());
        return String.join(". ", parts);
    }

    private void apresValidation(Runnable action, String quoi, Long id) {
        Runnable sur = () -> {
            try {
                action.run();
            } catch (RuntimeException e) {
                log.warn("Publication {} non {} : {}", id, quoi, e.getMessage());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    sur.run();
                }
            });
        } else {
            sur.run();
        }
    }
}
