package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class DocumentSearchSchemaInitializer {
    private final JdbcTemplate jdbc;

    /** Même dimension que l'index des publications (modèle de vecteurs configuré). */
    @Value("${spring.ai.vectorstore.pgvector.dimensions:1024}")
    private int dimension;

    @EventListener(ApplicationReadyEvent.class)
    public void init() {
        jdbc.execute("CREATE EXTENSION IF NOT EXISTS vector");
        jdbc.execute("CREATE TABLE IF NOT EXISTS document_passages (id BIGSERIAL PRIMARY KEY, document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, numero_page INTEGER NOT NULL, ordre_passage INTEGER NOT NULL, contenu TEXT NOT NULL, embedding vector(" + dimension + ") NOT NULL)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_document_passages_document ON document_passages(document_id)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_document_passages_embedding ON document_passages USING hnsw (embedding vector_cosine_ops)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_documents_public_search ON documents(statut,visibilite)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_documents_titre_fts ON documents USING GIN (to_tsvector('simple',coalesce(titre,'')))");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_documents_keywords_fts ON documents USING GIN (to_tsvector('simple',coalesce(mots_cles,'')))");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_documents_resume_fts ON documents USING GIN (to_tsvector('simple',coalesce(resume_fr,'') || ' ' || coalesce(resume_en,'')))");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_document_pages_fts ON document_pages USING GIN (to_tsvector('simple',coalesce(contenu,'')))");
        log.info("Schéma de recherche documentaire vérifié.");
    }
}
