
package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.ai.embedding.EmbeddingModel;

import org.projetweb.projetweb.dto.DocumentDto.RechercheDocumentDto;

import java.util.*;

@Service
@RequiredArgsConstructor
public class RechercheDocumentService {

    private final JdbcTemplate jdbc;
    private final EmbeddingModel embeddingModel;

    // =====================================================
    // 1. RECHERCHE LEXICALE
    // =====================================================

    @Transactional(readOnly = true)
    public RechercheDocumentDto rechercher(String q, int page, int taille) {

        if (q == null || q.isBlank()) {
            throw new IllegalArgumentException("La requête est obligatoire.");
        }

        int p = Math.max(0, page);
        int n = Math.min(50, Math.max(1, taille));
        int offset = p * n;

        // B-07 : seuls les documents publiés et accessibles
        // sans embargo actif sont visibles publiquement.
        String where = "d.statut='PUBLIE' " +
                "AND d.visibilite IN ('PUBLIC','PUBLIC_RESUME_SEUL') " +
                "AND (d.date_fin_embargo IS NULL OR d.date_fin_embargo <= CURRENT_TIMESTAMP)";

        Long total = jdbc.queryForObject(
                "SELECT count(DISTINCT d.id) " +
                        "FROM documents d " +
                        "LEFT JOIN document_pages dp ON dp.document_id=d.id " +
                        "WHERE " + where +
                        " AND (" +
                        "to_tsvector('simple',coalesce(d.titre,'')) @@ websearch_to_tsquery('simple',?) " +
                        "OR to_tsvector('simple',coalesce(d.mots_cles,'')) @@ websearch_to_tsquery('simple',?) " +
                        "OR to_tsvector('simple',coalesce(d.resume_fr,'')||' '||coalesce(d.resume_en,'')) @@ websearch_to_tsquery('simple',?) "
                        +
                        "OR (d.visibilite='PUBLIC' AND to_tsvector('simple',coalesce(dp.contenu,'')) @@ websearch_to_tsquery('simple',?))"
                        +
                        ")",

                Long.class,
                q, q, q, q);

        String sql = "SELECT d.id,d.titre,d.annee,d.auteurs," +
                "CASE WHEN d.visibilite='PUBLIC' THEN dp.numero_page ELSE NULL END numero_page," +

                "ts_headline('simple'," +
                "CASE WHEN d.visibilite='PUBLIC' " +
                "THEN coalesce(dp.contenu,d.resume_fr,d.resume_en,'') " +
                "ELSE coalesce(d.resume_fr,d.resume_en,'') END," +
                "websearch_to_tsquery('simple',?), " +
                "'MaxWords=45,MinWords=15,ShortWord=2,HighlightAll=false') extrait," +

                "(3*ts_rank(to_tsvector('simple',coalesce(d.titre,'')),websearch_to_tsquery('simple',?))+" +
                "2.5*ts_rank(to_tsvector('simple',coalesce(d.mots_cles,'')),websearch_to_tsquery('simple',?))+" +
                "2*ts_rank(to_tsvector('simple',coalesce(d.resume_fr,'')||' '||coalesce(d.resume_en,'')),websearch_to_tsquery('simple',?))+"
                +
                "ts_rank(to_tsvector('simple',coalesce(dp.contenu,'')),websearch_to_tsquery('simple',?))) score " +

                "FROM documents d " +

                "LEFT JOIN LATERAL (" +
                "SELECT p.numero_page,p.contenu " +
                "FROM document_pages p " +
                "WHERE p.document_id=d.id AND d.visibilite='PUBLIC' " +
                "ORDER BY ts_rank(to_tsvector('simple',coalesce(p.contenu,'')),websearch_to_tsquery('simple',?)) DESC "
                +
                "LIMIT 1" +
                ") dp ON TRUE " +

                "WHERE " + where +

                " AND (" +
                "to_tsvector('simple',coalesce(d.titre,'')) @@ websearch_to_tsquery('simple',?) " +
                "OR to_tsvector('simple',coalesce(d.mots_cles,'')) @@ websearch_to_tsquery('simple',?) " +
                "OR to_tsvector('simple',coalesce(d.resume_fr,'')||' '||coalesce(d.resume_en,'')) @@ websearch_to_tsquery('simple',?) "
                +
                "OR (d.visibilite='PUBLIC' AND to_tsvector('simple',coalesce(dp.contenu,'')) @@ websearch_to_tsquery('simple',?))"
                +
                ") " +

                "ORDER BY score DESC,d.id " +
                "LIMIT ? OFFSET ?";

        List<RechercheDocumentDto.Resultat> results = jdbc.query(
                sql,
                (rs, i) -> new RechercheDocumentDto.Resultat(
                        rs.getLong("id"),
                        rs.getString("titre"),
                        (Integer) rs.getObject("annee"),
                        rs.getString("auteurs"),
                        rs.getString("extrait"),
                        (Integer) rs.getObject("numero_page"),
                        rs.getDouble("score")),

                // 6 paramètres pour l'extrait, le classement et la sous-requête
                q, q, q, q, q, q,

                // 4 paramètres pour les conditions de recherche
                q, q, q, q,

                // Pagination
                n, offset);
        return new RechercheDocumentDto(
                q,
                results,
                p,
                n,
                total == null ? 0 : total);
    }

    // =====================================================
    // 2. THEMES PUBLICS
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> themes() {

        return jdbc.queryForList(
                "SELECT trim(x) theme,count(*) effectif " +
                        "FROM documents d " +
                        "CROSS JOIN LATERAL regexp_split_to_table(coalesce(d.mots_cles,''), '[,;|]') x " +
                        "WHERE d.statut='PUBLIE' " +
                        "AND d.visibilite IN ('PUBLIC','PUBLIC_RESUME_SEUL') " +
                        "AND (d.date_fin_embargo IS NULL OR d.date_fin_embargo <= CURRENT_TIMESTAMP) " +
                        "AND trim(x)<>'' " +
                        "GROUP BY trim(x) " +
                        "ORDER BY effectif DESC,theme " +
                        "LIMIT 100");
    }

    // =====================================================
    // 3. AUTOCOMPLETION
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> autocomplete(String prefix) {

        if (prefix == null || prefix.trim().length() < 2) {
            return List.of();
        }

        return jdbc.queryForList(
                "SELECT DISTINCT titre " +
                        "FROM documents " +
                        "WHERE statut='PUBLIE' " +
                        "AND visibilite IN ('PUBLIC','PUBLIC_RESUME_SEUL') " +
                        "AND (date_fin_embargo IS NULL OR date_fin_embargo <= CURRENT_TIMESTAMP) " +
                        "AND lower(titre) LIKE lower(?) " +
                        "ORDER BY titre " +
                        "LIMIT 10",

                prefix.trim() + "%");
    }

    // =====================================================
    // 4. DOCUMENTS SIMILAIRES
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> similaires(Long id, int limite) {

        return jdbc.queryForList(
                "SELECT d2.id,d2.titre,d2.annee," +
                        "min(p1.embedding <=> p2.embedding) distance " +

                        "FROM document_passages p1 " +

                        "JOIN document_passages p2 " +
                        "ON p1.document_id<>p2.document_id " +

                        "JOIN documents d1 ON d1.id=p1.document_id " +
                        "JOIN documents d2 ON d2.id=p2.document_id " +

                        "WHERE p1.document_id=? " +

                        // Document source accessible
                        "AND d1.statut='PUBLIE' " +
                        "AND d1.visibilite='PUBLIC' " +
                        "AND (d1.date_fin_embargo IS NULL OR d1.date_fin_embargo <= CURRENT_TIMESTAMP) " +

                        // Documents similaires accessibles
                        "AND d2.statut='PUBLIE' " +
                        "AND d2.visibilite='PUBLIC' " +
                        "AND (d2.date_fin_embargo IS NULL OR d2.date_fin_embargo <= CURRENT_TIMESTAMP) " +

                        "GROUP BY d2.id,d2.titre,d2.annee " +
                        "ORDER BY distance " +
                        "LIMIT ?",

                id,
                Math.min(20, Math.max(1, limite)));
    }

    // =====================================================
    // 5. INDEXATION DES PASSAGES POUR LES EMBEDDINGS
    // =====================================================

    @Transactional
    public void indexerPassages(Long documentId) {

        List<Map<String, Object>> pages = jdbc.queryForList(
                "SELECT numero_page,contenu " +
                        "FROM document_pages " +
                        "WHERE document_id=? " +
                        "ORDER BY numero_page",

                documentId);

        jdbc.update(
                "DELETE FROM document_passages WHERE document_id=?",
                documentId);

        int seq = 0;

        for (Map<String, Object> page : pages) {

            String text = Objects.toString(page.get("contenu"), "");

            String[] words = text.split("\\s+");

            for (int start = 0; start < words.length; start += 250) {

                String part = String.join(
                        " ",
                        Arrays.copyOfRange(
                                words,
                                start,
                                Math.min(words.length, start + 250)))
                        .trim();

                if (part.length() < 40) {
                    continue;
                }

                float[] v = embeddingModel.embed(part);

                String vector = vectorLiteral(v);

                jdbc.update(
                        "INSERT INTO document_passages(" +
                                "document_id,numero_page,ordre_passage,contenu,embedding" +
                                ") VALUES (?,?,?,?,?::vector)",

                        documentId,
                        page.get("numero_page"),
                        seq++,
                        part,
                        vector);
            }
        }
    }

    // =====================================================
    // 6. RECHERCHE HYBRIDE (LEXICALE + SEMANTIQUE)
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> hybride(String q, int limite) {

        if (q == null || q.isBlank()) {
            throw new IllegalArgumentException("La requête est obligatoire.");
        }

        int k = Math.min(30, Math.max(1, limite));

        // Recherche lexicale
        List<Map<String, Object>> lexical = jdbc.queryForList(
                "SELECT id,titre " +
                        "FROM documents " +
                        "WHERE statut='PUBLIE' " +
                        "AND visibilite IN ('PUBLIC','PUBLIC_RESUME_SEUL') " +
                        "AND (date_fin_embargo IS NULL OR date_fin_embargo <= CURRENT_TIMESTAMP) " +
                        "AND (" +
                        "to_tsvector('simple'," +
                        "coalesce(titre,'')||' '||" +
                        "coalesce(mots_cles,'')||' '||" +
                        "coalesce(resume_fr,'')||' '||" +
                        "coalesce(resume_en,'')) " +
                        "@@ websearch_to_tsquery('simple',?)) " +

                        "ORDER BY ts_rank(" +
                        "to_tsvector('simple'," +
                        "coalesce(titre,'')||' '||" +
                        "coalesce(mots_cles,'')||' '||" +
                        "coalesce(resume_fr,'')||' '||" +
                        "coalesce(resume_en,''))," +
                        "websearch_to_tsquery('simple',?)) DESC " +

                        "LIMIT 50",

                q, q);

        // Recherche sémantique
        String vec = vectorLiteral(embeddingModel.embed(q));

        List<Map<String, Object>> semantic = jdbc.queryForList(
                "SELECT d.id,d.titre," +
                        "min(p.embedding <=> ?::vector) distance " +

                        "FROM document_passages p " +
                        "JOIN documents d ON d.id=p.document_id " +

                        "WHERE d.statut='PUBLIE' " +
                        "AND d.visibilite='PUBLIC' " +
                        "AND (d.date_fin_embargo IS NULL OR d.date_fin_embargo <= CURRENT_TIMESTAMP) " +

                        "GROUP BY d.id,d.titre " +
                        "ORDER BY distance " +
                        "LIMIT 50",

                vec);

        // Fusion RRF
        Map<Long, Double> scores = new HashMap<>();
        Map<Long, String> titles = new HashMap<>();

        for (int i = 0; i < lexical.size(); i++) {

            Long id = ((Number) lexical.get(i).get("id")).longValue();

            scores.merge(
                    id,
                    1.0 / (60 + i + 1),
                    Double::sum);

            titles.put(
                    id,
                    Objects.toString(lexical.get(i).get("titre"), ""));
        }

        for (int i = 0; i < semantic.size(); i++) {

            Long id = ((Number) semantic.get(i).get("id")).longValue();

            scores.merge(
                    id,
                    1.0 / (60 + i + 1),
                    Double::sum);

            titles.put(
                    id,
                    Objects.toString(semantic.get(i).get("titre"), ""));
        }

        return scores.entrySet()
                .stream()
                .sorted(
                        Map.Entry.<Long, Double>comparingByValue().reversed())
                .limit(k)
                .map(e -> Map.<String, Object>of(
                        "documentId", e.getKey(),
                        "titre", titles.get(e.getKey()),
                        "scoreRrf", e.getValue()))
                .toList();
    }

    // =====================================================
    // 7. PASSAGES PUBLICS LES PLUS PROCHES (ASSISTANT PUBLIC)
    // =====================================================

    /** Passage d'un document en accès libre, avec sa distance cosinus à la question (0 = identique). */
    public record PassagePublic(Long documentId, String titre, Integer page, String contenu, double distance) {}

    /**
     * Passages des seuls documents publiés, en accès PUBLIC (texte intégral) et sans embargo actif :
     * un document « résumé seul », interne ou privé n'est jamais cité par l'assistant public.
     */
    @Transactional(readOnly = true)
    public List<PassagePublic> passagesPublics(String q, int limite) {
        String vec = vectorLiteral(embeddingModel.embed(q));
        return jdbc.query(
                "SELECT p.document_id,d.titre,p.numero_page,p.contenu,(p.embedding <=> ?::vector) distance " +
                        "FROM document_passages p " +
                        "JOIN documents d ON d.id=p.document_id " +
                        "WHERE d.statut='PUBLIE' " +
                        "AND d.visibilite='PUBLIC' " +
                        "AND (d.date_fin_embargo IS NULL OR d.date_fin_embargo <= CURRENT_TIMESTAMP) " +
                        "ORDER BY distance " +
                        "LIMIT ?",
                (rs, i) -> new PassagePublic(
                        rs.getLong("document_id"),
                        rs.getString("titre"),
                        (Integer) rs.getObject("numero_page"),
                        rs.getString("contenu"),
                        rs.getDouble("distance")),
                vec,
                Math.min(10, Math.max(1, limite)));
    }

    // =====================================================
    // 8. CONVERSION DU VECTEUR
    // =====================================================

    private String vectorLiteral(float[] v) {

        StringJoiner j = new StringJoiner(",", "[", "]");

        for (float x : v) {
            j.add(Float.toString(x));
        }

        return j.toString();
    }
}
