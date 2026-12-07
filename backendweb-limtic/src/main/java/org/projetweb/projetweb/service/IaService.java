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

    /**
     * Similarité cosinus minimale (0–1) d'un résultat de recherche par le sens. Mesurée avec bge-m3 sur
     * 15 publications : une requête hors sujet (« football », « cuisine italienne », « météo ») reste sous 0,40,
     * le meilleur résultat d'une requête du domaine dépasse 0,50, en français comme en anglais.
     */
    static final double SEUIL_SIMILARITE = 0.45;
    /** Seuls les résultats proches du meilleur sont gardés (écart de similarité au plus). */
    static final double ECART_MAX = 0.10;

    /** Garde les résultats au-dessus du seuil et à moins de {@link #ECART_MAX} du meilleur. */
    static <T> List<T> pertinents(List<T> liste, java.util.function.ToDoubleFunction<T> score, double seuil) {
        double meilleur = liste.stream().mapToDouble(score).max().orElse(0);
        return liste.stream()
                .filter(x -> score.applyAsDouble(x) >= seuil && score.applyAsDouble(x) >= meilleur - ECART_MAX)
                .sorted(Comparator.comparingDouble(score).reversed())
                .toList();
    }

    /** Pertinence 0–1 (1 = identique) : le score du vector store, sinon 1 − distance cosinus. */
    static double similarite(Document doc) {
        if (doc.getScore() != null) return doc.getScore();
        Object d = doc.getMetadata().get("distance");
        return d instanceof Number n ? 1 - n.doubleValue() : 0;
    }

    public SemanticSearchResponse rechercheSemantique(String requete) {

        List<Document> docs;
        try {
            docs = vectorStore.similaritySearch(SearchRequest.builder().query(requete).topK(10)
                    .similarityThreshold(SEUIL_SIMILARITE).build());
        } catch (Exception e) {
            throw new org.projetweb.projetweb.exception.IaIndisponibleException(e);
        }

        List<SemanticSearchResult> tous = docs.stream()
                .map(doc -> {
                    String texte = doc.getText() != null ? doc.getText() : "";
                    String extrait = texte.substring(0, Math.min(120, texte.length()));

                    return new SemanticSearchResult(
                            Long.parseLong(doc.getMetadata()
                                    .getOrDefault("publicationId", "0").toString()),
                            doc.getMetadata()
                                    .getOrDefault("titre", "").toString(),
                            similarite(doc),
                            extrait
                    );
                })
                .toList();
        // La plus pertinente d'abord (le score est une similarité, et non plus une distance)
        List<SemanticSearchResult> resultats = pertinents(tous, SemanticSearchResult::score, SEUIL_SIMILARITE);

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

    /** Similarité minimale d'une publication avec un domaine d'intérêt (nom et description de l'axe). */
    static final double SEUIL_RECOMMANDATION = 0.45;
    /** Score (0–100) minimal d'une recommandation. */
    static final int SCORE_MIN = 40;
    /** Score plancher d'une publication rattachée à l'un des axes d'intérêt. */
    static final int SCORE_AXE = 75;

    /**
     * Recommandations sans modèle de langage (réponse immédiate) : publications validées rattachées à l'un des
     * domaines d'intérêt du compte, ou proches de leur nom et de leur description dans l'index des vecteurs.
     * Les publications du compte lui-même ne lui sont pas recommandées.
     */
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public RecommandationResponse recommanderPublications(Compte compte) {
        Compte fresh = compteRepository.findByEmailAvecDomaines(compte.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Compte introuvable."));
        List<Domaine> domaines = fresh.getDomainesInterets();
        if (domaines == null || domaines.isEmpty()) return new RecommandationResponse(List.of());

        // Similarité de chaque publication avec son domaine d'intérêt le plus proche
        Map<Long, Double> similarites = new HashMap<>();
        Map<Long, Domaine> domaineProche = new HashMap<>();
        for (Domaine d : domaines) {
            List<Document> docs;
            try {
                docs = vectorStore.similaritySearch(SearchRequest.builder().query(requeteDomaine(d)).topK(15)
                        .similarityThreshold(SEUIL_RECOMMANDATION).build());
            } catch (Exception e) {
                // Index indisponible : seules les publications des axes d'intérêt sont recommandées
                log.warn("Index des publications indisponible pour les recommandations : {}", e.getMessage());
                docs = List.of();
            }
            for (Document doc : docs) {
                Long id = Long.valueOf(doc.getMetadata().getOrDefault("publicationId", "0").toString());
                double sim = similarite(doc);
                if (sim > similarites.getOrDefault(id, -1.0)) {
                    similarites.put(id, sim);
                    domaineProche.put(id, d);
                }
            }
        }

        Set<Long> ids = domaines.stream().map(Domaine::getId).collect(Collectors.toSet());
        Map<Long, Publication> candidats = new LinkedHashMap<>();
        publicationRepository.findAllById(similarites.keySet()).forEach(p -> candidats.put(p.getId(), p));
        publicationRepository.findByStatut(Publication.StatutPublication.PUBLIEE).stream()
                .filter(p -> p.getAxes().stream().anyMatch(a -> ids.contains(a.getId())))
                .forEach(p -> candidats.putIfAbsent(p.getId(), p));

        List<RecommandationResponse.PublicationRecommandee> liste = candidats.values().stream()
                .filter(p -> p.getStatut() == Publication.StatutPublication.PUBLIEE)
                .filter(p -> p.getCompte() == null || !Objects.equals(p.getCompte().getId(), fresh.getId()))
                .map(p -> recommandation(p, ids, domaines, similarites.get(p.getId()), domaineProche.get(p.getId())))
                .filter(r -> r.score() >= SCORE_MIN)
                .sorted(Comparator.comparingDouble(RecommandationResponse.PublicationRecommandee::score).reversed()
                        .thenComparing(Comparator.comparingInt(RecommandationResponse.PublicationRecommandee::annee).reversed()))
                .limit(10)
                .toList();
        return new RecommandationResponse(liste);
    }

    /** Texte cherché pour un domaine : son nom, sa description et sa description pour le classement. */
    static String requeteDomaine(Domaine d) {
        StringBuilder q = new StringBuilder(d.getNom());
        if (d.getDescription() != null && !d.getDescription().isBlank()) q.append(". ").append(d.getDescription().trim());
        if (d.getDescriptionPourClassement() != null && !d.getDescriptionPourClassement().isBlank()) {
            q.append(". ").append(d.getDescriptionPourClassement().trim());
        }
        return q.length() > 1500 ? q.substring(0, 1500) : q.toString();
    }

    /** Score 0–100 tiré de la similarité : 0,35 (sans rapport) → 0, 0,70 et plus → 100. */
    static int scoreSimilarite(Double sim) {
        if (sim == null) return 0;
        return (int) Math.max(0, Math.min(99, Math.round((sim - 0.35) / 0.35 * 100)));
    }

    static RecommandationResponse.PublicationRecommandee recommandation(Publication p, Set<Long> idsInteret,
            List<Domaine> domaines, Double sim, Domaine proche) {
        Domaine axe = p.getAxes().stream().filter(a -> idsInteret.contains(a.getId())).findFirst().orElse(null);
        int score = scoreSimilarite(sim);
        String raison;
        if (axe != null) {
            score = Math.max(score, SCORE_AXE);
            raison = "Publication de l'axe « " + axe.getNom() + " », l'un de vos domaines d'intérêt";
        } else {
            raison = "Proche de votre domaine d'intérêt « " + (proche != null ? proche.getNom() : domaines.get(0).getNom()) + " »";
        }
        List<String> mots = p.getMotsCles() == null ? List.of() : p.getMotsCles().stream().limit(3).toList();
        if (!mots.isEmpty()) raison += " — mots-clés : " + String.join(", ", mots);
        return new RecommandationResponse.PublicationRecommandee(p.getId(), p.getTitre(), p.getAnneePublication(),
                p.getMotsCles(), score, raison, p.getResume());
    }
}
