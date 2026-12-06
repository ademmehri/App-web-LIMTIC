package org.projetweb.projetweb.service;
import org.projetweb.projetweb.dto.IADto.RecommandationResponse;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.repository.CompteRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import java.util.*;
import java.util.stream.Collectors;
// ─── Spring & Spring AI ───────────────────────────────────────────
import org.apache.pdfbox.Loader;
import org.projetweb.projetweb.dto.IADto.*;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

// ─── PDFBox (lecture PDF) ─────────────────────────────────────────
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;

// ─── Jackson (parse JSON) ─────────────────────────────────────────
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

// ─── Lombok ───────────────────────────────────────────────────────
import lombok.extern.slf4j.Slf4j;

// ─── Java standard ────────────────────────────────────────────────
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.springframework.util.StringUtils.truncate;

@Service
@Slf4j
public class IaService {

    /** Modèle local avec délai maximal ; une panne devient « IA indisponible » (503). */
    private final org.projetweb.projetweb.service.ia.ModeleIa modele;
    private final VectorStore vectorStore;
    private final ObjectMapper objectMapper;
    private final PublicationRepository publicationRepository;
    // Ajouter le champ
    private final CompteRepository compteRepository;
    private final org.projetweb.projetweb.service.ia.DocumentsIaService documentsIa;
    public IaService(org.projetweb.projetweb.service.ia.ModeleIa modele,
                     VectorStore vectorStore,
                     ObjectMapper objectMapper,
                     PublicationRepository publicationRepository,
                     CompteRepository compteRepository,
                     org.projetweb.projetweb.service.ia.DocumentsIaService documentsIa) {
        this.documentsIa           = documentsIa;
        this.modele                = modele;
        this.vectorStore           = vectorStore;
        this.objectMapper          = objectMapper;
        this.publicationRepository = publicationRepository;
        this.compteRepository      = compteRepository;           // ← NOUVEAU
    }

    // ─── 1. Analyse complète ──────────────────────────────────────
    public AnalyseResponse analyserTexte(String texte) {
        String prompt = """
            Analyse ce texte scientifique et réponds UNIQUEMENT avec ce JSON
            (sans markdown, sans explication) :
            {
              "motsCles": ["mot1","mot2","mot3","mot4","mot5"],
              "recommandations": ["conseil1","conseil2"],
              "classification": "NLP|Vision|Cybersécurité|Apprentissage automatique|Général",
              "resume": "résumé en 2 phrases"
            }
            
            Texte : %s
            """.formatted(texte);

        String json = modele.demander(prompt);
        return parseJson(json, AnalyseResponse.class);
    }

    // ─── 2. Classification ────────────────────────────────────────
    public ClassificationResponse classifierPublication(String texte) {
        String prompt = """
            Classifie ce texte scientifique dans UNE catégorie parmi :
            [NLP, Vision, Cybersécurité, Apprentissage automatique, Général]
            
            Réponds UNIQUEMENT avec ce JSON :
            {"categorie": "...", "explication": "une phrase d'explication"}
            
            Texte : %s
            """.formatted(texte);

        String json = modele.demander(prompt);
        return parseJson(json, ClassificationResponse.class);
    }

    // ─── 3. Extraction mots-clés ──────────────────────────────────
    // ─── 3. Extraction mots-clés ─────────────────────────────────────
    public List<String> extraireMotsCles(String texte) {
        String prompt = """
        Task: extract exactly 5 scientific keywords from the text below.
        
        Rules (strict):
        - Only NOUNS or NOUN PHRASES that appear explicitly in the text
        - Prefer technical/domain-specific terms (algorithms, methods, fields)
        - No generic words (study, research, result, approach, method, work)
        - No verbs, no adjectives alone
        - Each keyword: 1 to 3 words max
        - Language: same as the text
        
        Output ONLY this JSON, nothing else:
        {"motsCles": ["term1", "term2", "term3", "term4", "term5"]}
        
        Text: %s
        """.formatted(truncate(texte));

        String json = modele.demander(prompt);
        try {
            String clean = json.replaceAll("```json|```", "").trim();
            int start = clean.indexOf('{');
            int end   = clean.lastIndexOf('}');
            if (start != -1 && end != -1) clean = clean.substring(start, end + 1);

            JsonNode node = objectMapper.readTree(clean);
            List<String> mots = objectMapper.convertValue(
                    node.get("motsCles"),
                    new TypeReference<List<String>>() {}
            );

            // ── Post-filtrage Java : supprimer les mots génériques ────
            List<String> stopwords = List.of(
                    "study", "research", "result", "approach", "method", "work",
                    "analysis", "system", "model", "propose", "paper", "étude",
                    "recherche", "résultat", "approche", "méthode", "travail",
                    "analyse", "système", "modèle", "article", "données", "data"
            );

            return mots.stream()
                    .filter(m -> m != null && !m.isBlank())
                    .filter(m -> stopwords.stream()
                            .noneMatch(sw -> m.toLowerCase().equals(sw)))
                    .limit(5)
                    .collect(Collectors.toList());

        } catch (Exception e) {
            log.error("Erreur parsing mots-clés", e);
            return List.of();
        }
    }

    // ─── 4. Indexer une publication (à appeler au save) ───────────
    public void indexerPublication(Long id, String titre, String resume) {
        // Identifiant stable : une publication revalidée remplace son vecteur au lieu de le dupliquer.
        String docId = java.util.UUID.nameUUIDFromBytes(("publication-" + id)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
        Document doc = new Document(
                docId,
                titre + " " + (resume == null ? "" : resume),
                Map.of("publicationId", id.toString(), "titre", titre)
        );
        vectorStore.delete(List.of(docId));
        vectorStore.add(List.of(doc));
        log.info("Publication {} indexée dans le vector store", id);
    }

    /** Retire une publication de l'index (rejet, modification, suppression). */
    public void retirerPublication(Long id) {
        vectorStore.delete(List.of(java.util.UUID.nameUUIDFromBytes(("publication-" + id)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString()));
        log.info("Publication {} retirée du vector store", id);
    }

    public SemanticSearchResponse rechercheSemantique(String requete) {

        List<Document> docs;
        try {
            docs = vectorStore.similaritySearch(SearchRequest.builder().query(requete).topK(5).build());
        } catch (Exception e) {
            throw new org.projetweb.projetweb.exception.IaIndisponibleException(e);
        }

        List<SemanticSearchResult> resultats = docs.stream()
                .map(doc -> {
                    String texte = doc.getText() != null ? doc.getText() : "";
                    String extrait = texte.substring(0, Math.min(120, texte.length()));

                    return new SemanticSearchResult(
                            Long.parseLong(doc.getMetadata()
                                    .getOrDefault("publicationId", "0").toString()),
                            doc.getMetadata()
                                    .getOrDefault("titre", "").toString(),
                            ((Number) doc.getMetadata().getOrDefault("distance", 0.0)).doubleValue(),
                            extrait
                    );
                })
                .collect(Collectors.toList());

        return new SemanticSearchResponse(resultats);
    }
    // ─── 6. Recommandations ───────────────────────────────────────
    public List<String> recommander(String titre, List<String> autresTitres) {
        String prompt = """
            Publication : "%s"
            
            Parmi ces titres, recommande les 3 plus similaires :
            %s
            
            Réponds UNIQUEMENT avec ce JSON :
            {"recommandations": ["titre1", "titre2", "titre3"]}
            """.formatted(titre, String.join("\n", autresTitres));

        String json = modele.demander(prompt);
        try {
            JsonNode node = objectMapper.readTree(json);
            return objectMapper.convertValue(
                    node.get("recommandations"),
                    new TypeReference<List<String>>() {}
            );
        } catch (Exception e) {
            log.error("Erreur parsing recommandations", e);
            return List.of();
        }
    }

    // ─── Helper JSON ──────────────────────────────────────────────
    private <T> T parseJson(String json, Class<T> clazz) {
        try {
            // Nettoyer les backticks markdown si présents
            String clean = json.replaceAll("```json|```", "").trim();
            return objectMapper.readValue(clean, clazz);
        } catch (Exception e) {
            log.error("Erreur parsing JSON : {}", json, e);
            throw new org.projetweb.projetweb.exception.IaIndisponibleException("La réponse de l'IA est inexploitable. Réessayez.");
        }
    }
    // ─── Résumé depuis une publication en DB ──────────────────────────
    public ResumerResponse resumerRapport(Long publicationId) {

        // ✅ this.publicationRepository (instance) et non PublicationRepository (classe)
        Publication pub = publicationRepository.findById(publicationId)
                .orElseThrow(() -> new RuntimeException("Publication non trouvée"));

        String texteComplet = """
        Titre : %s
        Résumé : %s
        Mots-clés : %s
        Année : %d
        """.formatted(
                pub.getTitre(),
                pub.getResume(),
                String.join(", ", pub.getMotsCles()),
                pub.getAnneePublication()
        );

        return genererResume(texteComplet);
    }

    // ─── Résumé depuis un fichier PDF uploadé ─────────────────────────


    public ResumerResponse resumerPdf(MultipartFile fichier) {
        try {
            PDDocument document = Loader.loadPDF(fichier.getBytes());
            PDFTextStripper stripper = new PDFTextStripper();

            // ✅ Lire seulement les 2 premières pages
            stripper.setStartPage(1);
            stripper.setEndPage(2);

            String texte = stripper.getText(document);
            document.close();
            int nombreMots = texte.isBlank() ? 0 : texte.trim().split("\\s+").length;

            // 1. Résumé et mots-clés de l'auteur, lus dans l'article (sans IA).
            org.projetweb.projetweb.service.ia.ResumeAuteur.Extrait auteur =
                    org.projetweb.projetweb.service.ia.ResumeAuteur.extraire(texte);
            if (auteur.resume() != null) {
                return new ResumerResponse(auteur.resume(), null, List.of(), null, nombreMots, auteur.motsCles(), true);
            }

            // 2. Sans intitulé reconnu : l'IA cherche le résumé tel qu'il est écrit dans le texte.
            String debut = org.projetweb.projetweb.service.ia.ModeleIa.limiter(texte, 6000);
            var p = documentsIa.proposerDepuisTexte(debut);
            List<String> mots = !auteur.motsCles().isEmpty() ? auteur.motsCles() : p.motsCles();
            String resume = p.resumeFr() != null ? p.resumeFr() : p.resumeEn();
            if (resume != null) {
                return new ResumerResponse(org.projetweb.projetweb.service.ia.ResumeAuteur.couper(resume,
                        org.projetweb.projetweb.service.ia.ResumeAuteur.MAX_RESUME), null, List.of(), null, nombreMots, mots, true);
            }

            // 3. L'article n'a pas de résumé : l'IA en rédige un, à relire.
            ResumerResponse r = genererResume(org.projetweb.projetweb.service.ia.ModeleIa.limiter(texte, 4000));
            return new ResumerResponse(r.resume(), r.resumeCourt(), r.pointsCles(), r.conclusion(), nombreMots, mots, false);

        } catch (IOException e) {
            log.error("Erreur lecture PDF", e);
            throw new RuntimeException("Impossible de lire le PDF");
        }
    }

    // ─── Méthode commune de résumé ────────────────────────────────────
    private ResumerResponse genererResume(String texte) {
        String prompt = """
    Analyse ce texte scientifique. Réponds UNIQUEMENT avec ce JSON (sans markdown) :
    {
      "resume": "3 phrases max",
      "resumeCourt": "1 phrase",
      "pointsCles": ["point 1", "point 2", "point 3"],
      "conclusion": "1 phrase",
      "nombreMots": 0
    }
    Texte : %s
    """.formatted(texte);

        String json = modele.demander(prompt);

        ResumerResponse response = parseJson(json, ResumerResponse.class);
        int nombreMots = texte.split("\\s+").length;

        return new ResumerResponse(
                response.resume(),
                response.resumeCourt(),
                response.pointsCles(),
                response.conclusion(),
                nombreMots,
                List.of(),
                false
        );
    }
    // ─── 7. Recommandation par domaines d'intérêt ─────────────────────────────
    public RecommandationResponse recommanderPublications(Compte compte) {

        log.info("▶ recommanderPublications pour : {}", compte.getEmail());

        // ── 1. Charger le compte avec ses domaines ────────────────────────
        Compte fresh;
        try {
            fresh = compteRepository.findByEmailAvecDomaines(compte.getEmail())
                    .orElseThrow(() -> new RuntimeException(
                            "Compte introuvable : " + compte.getEmail()));
        } catch (Exception e) {
            log.error("❌ Erreur chargement compte : {}", e.getMessage());
            throw e;
        }

        List<Domaine> domaines = fresh.getDomainesInterets();
        log.info("✅ Domaines trouvés : {}",
                domaines.stream().map(Domaine::getNom).toList());

        if (domaines == null || domaines.isEmpty()) {
            log.warn("⚠️ Aucun domaine d'intérêt — retour liste vide");
            return new RecommandationResponse(List.of());
        }

        List<String> nomsDomaines = domaines.stream().map(Domaine::getNom).toList();

        // ── 2. Recherche sémantique ───────────────────────────────────────
        Map<Long, Double> scoresVecteur = new LinkedHashMap<>();

        for (String domaine : nomsDomaines) {
            try {
                List<Document> docs = vectorStore.similaritySearch(
                        SearchRequest.builder().query(domaine).topK(10).build());
                log.info("✅ VectorStore '{}' → {} résultats", domaine, docs.size());

                docs.forEach(doc -> {
                    String idStr = doc.getMetadata()
                            .getOrDefault("publicationId", "0").toString();
                    Long id = Long.parseLong(idStr);
                    double dist = ((Number) doc.getMetadata()
                            .getOrDefault("distance", 0.0)).doubleValue();
                    scoresVecteur.merge(id, dist, Double::sum);
                });
            } catch (Exception e) {
                log.error("❌ Erreur VectorStore pour '{}' : {}", domaine, e.getMessage(), e);
                throw new RuntimeException("Erreur VectorStore : " + e.getMessage(), e);
            }
        }

        log.info("✅ Candidats trouvés : {} publications", scoresVecteur.size());

        if (scoresVecteur.isEmpty()) {
            log.warn("⚠️ VectorStore vide — publications non indexées ?");
            return new RecommandationResponse(List.of());
        }

        // ── 3. Charger les publications candidates ────────────────────────
        List<Long> candidatsIds = new ArrayList<>(scoresVecteur.keySet());
        List<Publication> candidats = publicationRepository.findAllById(candidatsIds)
                .stream()
                .filter(p -> p.getStatut() == Publication.StatutPublication.PUBLIEE)
                .toList();

        log.info("✅ Publications publiées candidates : {}", candidats.size());

        if (candidats.isEmpty()) {
            return new RecommandationResponse(List.of());
        }

        // ── 4. Appel Gemini ───────────────────────────────────────────────
        String prompt = buildPromptRecommandation(nomsDomaines, candidats);
        log.info("▶ Envoi prompt Gemini ({} caractères)...", prompt.length());

        String jsonBrut;
        try {
            jsonBrut = modele.demander(prompt);
            log.info("✅ Réponse Gemini reçue ({} caractères)", jsonBrut.length());
            log.debug("Réponse brute : {}", jsonBrut);
        } catch (Exception e) {
            log.error("❌ Erreur Gemini : {}", e.getMessage(), e);
            throw new RuntimeException("Erreur Gemini Flash : " + e.getMessage(), e);
        }

        // ── 5. Parser ─────────────────────────────────────────────────────
        return parseEtEnrichir(jsonBrut, candidats);
    }

// ── Prompt ────────────────────────────────────────────────────────────────

    private String buildPromptRecommandation(List<String> domaines,
                                             List<Publication> candidats) {

        // ── Construire une liste lisible (pas du JSON brut) ──
        StringBuilder pubsStr = new StringBuilder();
        for (Publication p : candidats) {
            String resume = p.getResume() != null
                    ? p.getResume().substring(0, Math.min(150, p.getResume().length()))
                    : "";
            pubsStr.append(String.format(
                    "- ID:%d | Titre: %s | Mots-clés: %s | Résumé: %s%n",
                    p.getId(),
                    p.getTitre(),
                    String.join(", ", p.getMotsCles()),
                    resume
            ));
        }

        // ── Exemple concret dans le prompt (few-shot) ──
        return """
        Tu es un moteur de recommandation académique.
        Domaines d'intérêt de l'utilisateur : %s.
        
        Publications à évaluer :
        %s
        
        INSTRUCTIONS STRICTES :
        1. Attribue un score de 0 à 100 à chaque publication selon sa pertinence avec les domaines ci-dessus.
        2. Rédige une courte raison en français (1 phrase).
        3. Retourne UNIQUEMENT un tableau JSON. Aucun texte avant ou après.
        4. Format OBLIGATOIRE — exemple :
        [{"id": 12, "score": 87, "raison": "Directement lié au NLP et à l'arabe"},{"id": 19, "score": 45, "raison": "Lié à la cybersécurité mais pas au domaine principal"}]
        
        Commence directement par [ et termine par ].
        """.formatted(
                String.join(", ", domaines),
                pubsStr.toString()
        );
    }

// ── Parser + enrichir depuis la BDD ─────────────────────────────────────

    private RecommandationResponse parseEtEnrichir(String jsonBrut,
                                                   List<Publication> candidats) {

        Map<Long, Publication> pubMap = candidats.stream()
                .collect(Collectors.toMap(Publication::getId, p -> p));

        try {
            String clean = jsonBrut.replaceAll("```json|```", "").trim();
            int debut = clean.indexOf('[');
            int fin   = clean.lastIndexOf(']');
            if (debut != -1 && fin != -1) {
                clean = clean.substring(debut, fin + 1);
            }

            List<Map<String, Object>> scores = objectMapper.readValue(
                    clean, new TypeReference<List<Map<String, Object>>>() {});

            List<RecommandationResponse.PublicationRecommandee> result = scores.stream()
                    .map(s -> {
                        // ── Null-safe : ignorer les entrées sans id ou score ──
                        Object idObj    = s.get("id");
                        Object scoreObj = s.get("score");

                        if (idObj == null || scoreObj == null) {
                            log.warn("⚠️ Entrée IA ignorée (id ou score manquant) : {}", s);
                            return null;
                        }

                        Long   id     = ((Number) idObj).longValue();
                        double score  = ((Number) scoreObj).doubleValue();
                        String raison = (String) s.getOrDefault("raison", "");

                        Publication pub = pubMap.get(id);
                        if (pub == null) {
                            log.warn("⚠️ Publication id={} absente en BDD", id);
                            return null;
                        }

                        return new RecommandationResponse.PublicationRecommandee(
                                pub.getId(),
                                pub.getTitre(),
                                pub.getAnneePublication(),
                                pub.getMotsCles(),
                                score,
                                raison,
                                pub.getResume()
                        );
                    })
                    .filter(Objects::nonNull)
                    .filter(r -> r.score() >= 30)
                    .limit(10)
                    .toList();

            // ── Fallback : si l'IA n'a rien scoré, on retourne les candidats avec score=50 ──
            if (result.isEmpty() && !candidats.isEmpty()) {
                log.warn("⚠️ Aucun résultat scoré — fallback sur les candidats bruts");
                result = candidats.stream()
                        .limit(10)
                        .map(pub -> new RecommandationResponse.PublicationRecommandee(
                                pub.getId(),
                                pub.getTitre(),
                                pub.getAnneePublication(),
                                pub.getMotsCles(),
                                50.0,
                                "Correspondance par domaine d'intérêt",
                                pub.getResume()
                        ))
                        .toList();
            }

            return new RecommandationResponse(result);

        } catch (Exception e) {
            log.error("Erreur parsing recommandations IA : {}", jsonBrut, e);
            // Fallback propre plutôt que liste vide
            return new RecommandationResponse(
                    candidats.stream()
                            .limit(5)
                            .map(pub -> new RecommandationResponse.PublicationRecommandee(
                                    pub.getId(),
                                    pub.getTitre(),
                                    pub.getAnneePublication(),
                                    pub.getMotsCles(),
                                    50.0,
                                    "Recommandé par similarité sémantique",
                                    pub.getResume()
                            ))
                            .toList()
            );
        }
    }
}
