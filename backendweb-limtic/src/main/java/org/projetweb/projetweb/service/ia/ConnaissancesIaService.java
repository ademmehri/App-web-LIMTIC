package org.projetweb.projetweb.service.ia;

import org.projetweb.projetweb.dto.MembreDtos.ChercheurListeDto;
import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.projetweb.projetweb.model.AuteurPublication;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.service.MembrePublicService;
import org.projetweb.projetweb.service.PublicationService;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Recherches appuyées sur l'index des publications publiées (embeddings nomic-embed-text, pgvector).
 * Seul le contenu public est consulté : publications publiées et visibles, fiches chercheurs validées.
 */
@Service
public class ConnaissancesIaService {

    static final int MAX_QUESTION = 300;

    public record PublicationCitee(Long id, String titre, Integer annee) {}
    public record Expert(ChercheurListeDto chercheur, double score, List<PublicationCitee> publications) {}

    private final VectorStore index;
    private final PublicationRepository publications;
    private final ChercheurRepository chercheurs;
    private final MembrePublicService membres;

    public ConnaissancesIaService(VectorStore index, PublicationRepository publications, ChercheurRepository chercheurs,
                                  MembrePublicService membres) {
        this.index = index;
        this.publications = publications;
        this.chercheurs = chercheurs;
        this.membres = membres;
    }

    /** Publication indexée et proximité (1 = identique), dans l'ordre de l'index. */
    record Proche(Publication publication, double similarite) {}

    /** Publications publiques les plus proches du texte. */
    List<Proche> proches(String texte, int k) {
        List<Document> docs;
        try {
            docs = index.similaritySearch(SearchRequest.builder().query(texte).topK(k).build());
        } catch (Exception e) {
            throw new IaIndisponibleException(e);
        }
        Map<Long, Double> similarite = new LinkedHashMap<>();
        for (Document d : docs) {
            try {
                Long id = Long.valueOf(String.valueOf(d.getMetadata().get("publicationId")));
                Object dist = d.getMetadata().get("distance");
                double s = dist instanceof Number n ? Math.max(0, 1 - n.doubleValue()) : (d.getScore() == null ? 0 : d.getScore());
                similarite.merge(id, s, Math::max);
            } catch (NumberFormatException ignore) {
                // entrée de l'index sans identifiant de publication
            }
        }
        Map<Long, Publication> parId = new HashMap<>();
        publications.findAllById(similarite.keySet()).forEach(p -> parId.put(p.getId(), p));
        List<Proche> out = new ArrayList<>();
        similarite.forEach((id, s) -> {
            Publication p = parId.get(id);
            if (p != null && PublicationService.visible(p, null)) out.add(new Proche(p, s));
        });
        return out;
    }

    // ── 3. « Qui travaille sur… ? » ─────────────────────────────────

    /**
     * Chercheurs du LIMTIC (fiche publique) dont les publications sont les plus proches de la question,
     * avec ces publications en justification.
     */
    @Transactional(readOnly = true)
    public List<Expert> experts(String question) {
        String q = question(question);
        Map<Long, Double> score = new HashMap<>();
        Map<Long, Chercheur> fiche = new HashMap<>();
        Map<Long, List<PublicationCitee>> cites = new HashMap<>();
        for (Proche pr : proches(q, 25)) {
            Publication p = pr.publication();
            for (Chercheur c : auteursDuLabo(p)) {
                score.merge(c.getId(), pr.similarite(), Double::sum);
                fiche.putIfAbsent(c.getId(), c);
                List<PublicationCitee> l = cites.computeIfAbsent(c.getId(), x -> new ArrayList<>());
                if (l.size() < 3 && l.stream().noneMatch(x -> x.id().equals(p.getId()))) {
                    l.add(new PublicationCitee(p.getId(), p.getTitre(), p.getAnneePublication() == 0 ? null : p.getAnneePublication()));
                }
            }
        }
        return score.entrySet().stream()
                .sorted(Map.Entry.<Long, Double>comparingByValue().reversed())
                .map(e -> membres.fichePublique(fiche.get(e.getKey()))
                        .map(dto -> new Expert(dto, Math.round(e.getValue() * 100) / 100.0, cites.get(e.getKey()))))
                .flatMap(Optional::stream)
                .limit(6)
                .toList();
    }

    /** Auteurs membres du laboratoire ; à défaut de liste d'auteurs, le chercheur qui a déposé la publication. */
    private List<Chercheur> auteursDuLabo(Publication p) {
        List<Chercheur> out = new ArrayList<>();
        if (p.getAuteurs() != null) {
            for (AuteurPublication a : p.getAuteurs()) {
                if (a.getChercheur() != null && out.stream().noneMatch(c -> c.getId().equals(a.getChercheur().getId()))) out.add(a.getChercheur());
            }
        }
        if (out.isEmpty() && p.getCompte() != null) chercheurs.findByCompteId(p.getCompte().getId()).ifPresent(out::add);
        return out;
    }

    static String question(String q) {
        if (q == null || q.isBlank()) throw new IllegalArgumentException("Posez une question ou décrivez un sujet.");
        String t = q.trim();
        if (t.length() > MAX_QUESTION) throw new IllegalArgumentException("Question trop longue (" + MAX_QUESTION + " caractères au plus).");
        return t;
    }
}
