package org.projetweb.projetweb.service.ia;

import org.projetweb.projetweb.service.RechercheDocumentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Rattrapage de l'indexation par l'IA : les documents traités pendant qu'Ollama ne répondait pas
 * (texte extrait, aucun passage indexé) sont indexés dès que l'IA est de nouveau disponible.
 */
@Component
public class IndexationDocumentsEnAttente {

    private static final Logger log = LoggerFactory.getLogger(IndexationDocumentsEnAttente.class);

    private final JdbcTemplate jdbc;
    private final RechercheDocumentService recherche;
    private final ModeleIa modele;
    private final boolean actif;

    public IndexationDocumentsEnAttente(JdbcTemplate jdbc, RechercheDocumentService recherche, ModeleIa modele,
                                        @Value("${app.ia.rattrapage-indexation:true}") boolean actif) {
        this.jdbc = jdbc;
        this.recherche = recherche;
        this.modele = modele;
        this.actif = actif;
    }

    @Scheduled(initialDelayString = "${app.ia.rattrapage-delai-initial-ms:120000}",
               fixedDelayString = "${app.ia.rattrapage-intervalle-ms:600000}")
    public void rattraper() {
        if (!actif || !modele.disponible()) return;
        List<Long> enAttente;
        try {
            enAttente = jdbc.queryForList("""
                    SELECT d.id FROM documents d
                    WHERE d.statut IN ('A_VERIFIER', 'PUBLIE')
                      AND EXISTS (SELECT 1 FROM document_pages p WHERE p.document_id = d.id AND length(trim(p.contenu)) >= 40)
                      AND NOT EXISTS (SELECT 1 FROM document_passages x WHERE x.document_id = d.id)
                    ORDER BY d.id LIMIT 20""", Long.class);
        } catch (Exception e) {
            log.debug("Rattrapage de l'indexation impossible : {}", e.getMessage());
            return;
        }
        for (Long id : enAttente) {
            try {
                recherche.indexerPassages(id);
                log.info("Document {} indexé (rattrapage).", id);
            } catch (Exception e) {
                log.warn("Rattrapage de l'indexation interrompu au document {} : {}", id, e.getMessage());
                return; // l'IA ne répond plus : on réessaiera au prochain passage
            }
        }
    }
}
