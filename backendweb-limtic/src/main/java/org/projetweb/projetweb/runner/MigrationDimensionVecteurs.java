package org.projetweb.projetweb.runner;

import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.IndexationPublications;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Changement de modèle de vecteurs (nomic-embed-text, 768 dimensions → bge-m3, 1024) : au démarrage, si une table
 * de vecteurs n'a pas la dimension configurée, ses vecteurs sont recalculés avec le modèle actuel.
 * <ul>
 *   <li>{@code vector_store} (publications validées) : vidée, colonne redimensionnée, publications réindexées ;</li>
 *   <li>{@code document_passages} (bibliothèque) : le texte des passages est conservé, seuls leurs vecteurs
 *       sont recalculés.</li>
 * </ul>
 * Rien n'est modifié si le modèle ne répond pas ou ne produit pas des vecteurs de la dimension configurée : la
 * migration est retentée au démarrage suivant.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
@Slf4j
public class MigrationDimensionVecteurs implements ApplicationRunner {

    private final JdbcTemplate jdbc;
    private final EmbeddingModel embeddings;
    private final PublicationRepository publications;
    private final IndexationPublications indexation;
    private final TransactionTemplate transaction;
    private final int dimension;

    public MigrationDimensionVecteurs(JdbcTemplate jdbc, EmbeddingModel embeddings, PublicationRepository publications,
                                      IndexationPublications indexation, PlatformTransactionManager transactions,
                                      @Value("${spring.ai.vectorstore.pgvector.dimensions:1024}") int dimension) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
        this.publications = publications;
        this.indexation = indexation;
        this.transaction = new TransactionTemplate(transactions);
        this.dimension = dimension;
    }

    @Override
    public void run(ApplicationArguments args) {
        Integer publicationsDim = dimension("vector_store");
        Integer passagesDim = dimension("document_passages");
        boolean publicationsAMigrer = publicationsDim != null && publicationsDim != dimension;
        boolean passagesAMigrer = passagesDim != null && passagesDim != dimension;
        if (!publicationsAMigrer && !passagesAMigrer) return;

        if (!modeleDisponible()) return;
        if (publicationsAMigrer) migrerPublications(publicationsDim);
        if (passagesAMigrer) migrerPassages(passagesDim);
    }

    /** Dimension de la colonne {@code embedding}, ou null si la table n'existe pas. */
    Integer dimension(String table) {
        List<Integer> r = jdbc.queryForList(
                "SELECT atttypmod FROM pg_attribute WHERE attrelid = to_regclass(?) AND attname = 'embedding'",
                Integer.class, table);
        return r.isEmpty() || r.get(0) == null || r.get(0) <= 0 ? null : r.get(0);
    }

    private boolean modeleDisponible() {
        try {
            int d = embeddings.embed("test").length;
            if (d == dimension) return true;
            log.warn("Vecteurs de {} dimensions produits, {} attendues : migration des vecteurs reportée.", d, dimension);
        } catch (RuntimeException e) {
            log.warn("Modèle de vecteurs injoignable ({}) : migration des vecteurs reportée au prochain démarrage.", e.getMessage());
        }
        return false;
    }

    private void migrerPublications(int ancienne) {
        log.info("Index des publications : passage de {} à {} dimensions…", ancienne, dimension);
        transaction.executeWithoutResult(s -> {
            jdbc.execute("TRUNCATE vector_store");
            jdbc.execute("DROP INDEX IF EXISTS spring_ai_vector_index");
            jdbc.execute("ALTER TABLE vector_store ALTER COLUMN embedding TYPE vector(" + dimension + ")");
            jdbc.execute("CREATE INDEX IF NOT EXISTS spring_ai_vector_index ON vector_store USING hnsw (embedding vector_cosine_ops)");
        });
        // Même texte indexé qu'à la validation (titre, support, auteurs, axes, mots-clés, résumé)
        TransactionTemplate lecture = new TransactionTemplate(transaction.getTransactionManager());
        lecture.setReadOnly(true);
        int n = lecture.execute(s -> {
            List<Publication> publiees = publications.findByStatut(Publication.StatutPublication.PUBLIEE);
            publiees.forEach(indexation::indexer);
            return publiees.size();
        });
        log.info("Index des publications : {} publications réindexées.", n);
    }

    private void migrerPassages(int ancienne) {
        List<Map<String, Object>> passages = jdbc.queryForList("SELECT id, contenu FROM document_passages ORDER BY id");
        log.info("Passages des documents : {} vecteurs à recalculer ({} → {} dimensions)…", passages.size(), ancienne, dimension);
        // Tous les vecteurs sont calculés avant de toucher à la table : un échec laisse l'ancien index intact
        List<Object[]> nouveaux = new ArrayList<>();
        try {
            for (Map<String, Object> p : passages) {
                nouveaux.add(new Object[]{litteral(embeddings.embed(String.valueOf(p.get("contenu")))), p.get("id")});
            }
        } catch (RuntimeException e) {
            log.warn("Passages des documents non migrés ({}) : nouvel essai au prochain démarrage.", e.getMessage());
            return;
        }
        transaction.executeWithoutResult(s -> {
            jdbc.execute("DROP INDEX IF EXISTS idx_document_passages_embedding");
            jdbc.execute("ALTER TABLE document_passages ALTER COLUMN embedding DROP NOT NULL");
            jdbc.execute("ALTER TABLE document_passages ALTER COLUMN embedding TYPE vector(" + dimension + ") USING NULL");
            jdbc.batchUpdate("UPDATE document_passages SET embedding = ?::vector WHERE id = ?", nouveaux);
            jdbc.execute("ALTER TABLE document_passages ALTER COLUMN embedding SET NOT NULL");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_document_passages_embedding ON document_passages USING hnsw (embedding vector_cosine_ops)");
        });
        log.info("Passages des documents : {} vecteurs recalculés.", nouveaux.size());
    }

    static String litteral(float[] v) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) {
            if (i > 0) b.append(',');
            b.append(v[i]);
        }
        return b.append(']').toString();
    }
}
