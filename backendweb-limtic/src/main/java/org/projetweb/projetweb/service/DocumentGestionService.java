package org.projetweb.projetweb.service;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;
import org.projetweb.projetweb.model.DocumentModel.DocumentHistorique;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentPageRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentReferenceRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Year;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Gestion des documents en complément de {@link DocumentService} (partie 3) : correction des métadonnées
 * extraites, nouveau traitement d'un document, suppression complète et liste paginée.
 */
@Service
@Slf4j
public class DocumentGestionService {

    private static final Set<String> LANGUES = Set.of("FR", "EN", "INCONNUE");
    private static final Pattern DOI = Pattern.compile("^10\\.\\d{4,9}/\\S+$");

    /** Corps de PUT /api/documents/{id} : auteurs et mots-clés séparés par « ; ». */
    public record Metadonnees(@NotBlank @Size(max = 255) String titre, @Size(max = 4000) String auteurs, Integer annee,
                              @Size(max = 100) String doi, String langue, @Size(max = 20000) String resumeFr,
                              @Size(max = 20000) String resumeEn, @Size(max = 4000) String motsCles) {}

    /** Page de la liste : éléments, nombre total, page (à partir de 0) et taille. */
    public record PageDocuments(List<Document> elements, long total, int page, int taille) {}

    private final DocumentRepository documents;
    private final DocumentPageRepository pages;
    private final DocumentReferenceRepository references;
    private final JdbcTemplate jdbc;
    private final AccesDocumentService acces;

    public DocumentGestionService(DocumentRepository documents, DocumentPageRepository pages,
                                  DocumentReferenceRepository references, JdbcTemplate jdbc, AccesDocumentService acces) {
        this.documents = documents;
        this.pages = pages;
        this.references = references;
        this.jdbc = jdbc;
        this.acces = acces;
    }

    /**
     * Fiche publique d'un document : publié, public ou « public, résumé seul », embargo terminé ; sinon 404
     * (un document privé ou interne ne se distingue pas d'un document inexistant). Le fichier n'est
     * téléchargeable que pour un document entièrement public.
     */
    public record FichePublique(Long id, String titre, String auteurs, Integer annee, String doi, String langue,
                                String resumeFr, String resumeEn, String motsCles, boolean telechargeable,
                                Long publicationId) {}

    @Transactional(readOnly = true)
    public FichePublique fichePublique(Long id) {
        Document d = documents.findById(id).filter(DocumentGestionService::estPublic)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document introuvable."));
        return new FichePublique(d.getId(), d.getTitre(), d.getAuteurs(), d.getAnnee(), d.getDoi(), d.getLangue(),
                d.getResumeFr(), d.getResumeEn(), d.getMotsCles(), d.getVisibilite() == Document.VisibiliteDocument.PUBLIC,
                d.getPublication() == null ? null : d.getPublication().getId());
    }

    /** Même règle que la recherche publique (B-07). */
    static boolean estPublic(Document d) {
        return d.getStatut() == Document.StatutDocument.PUBLIE
                && (d.getVisibilite() == Document.VisibiliteDocument.PUBLIC || d.getVisibilite() == Document.VisibiliteDocument.PUBLIC_RESUME_SEUL)
                && (d.getDateFinEmbargo() == null || !d.getDateFinEmbargo().isAfter(java.time.LocalDateTime.now()));
    }

    /** Liste paginée de l'espace de gestion : tous les documents pour le staff, ses propres documents pour un chercheur. */
    @Transactional(readOnly = true)
    public PageDocuments page(org.projetweb.projetweb.model.Compte compte, int page, int taille) {
        if (page < 0 || taille < 1 || taille > 200) throw new IllegalArgumentException("Pagination : page ≥ 0, taille de 1 à 200.");
        var p = acces.page(compte, org.springframework.data.domain.PageRequest.of(page, taille, Sort.by(Sort.Direction.DESC, "dateCreation")));
        return new PageDocuments(p.getContent(), p.getTotalElements(), page, taille);
    }

    /** Correction des métadonnées extraites ; impossible pendant le traitement. */
    @Transactional
    public Document modifier(Long id, Metadonnees m) {
        Document d = charger(id);
        if (d.getStatut() == Document.StatutDocument.TELEVERSE || d.getStatut() == Document.StatutDocument.EN_TRAITEMENT) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le document est en cours de traitement : réessayez une fois l’extraction terminée.");
        }
        int anneeMax = Year.now().getValue() + 1;
        if (m.annee() != null && (m.annee() < 1900 || m.annee() > anneeMax)) {
            throw new IllegalArgumentException("Année invalide : entre 1900 et " + anneeMax + ".");
        }
        String doi = vide(m.doi());
        if (doi != null) {
            doi = doi.replaceFirst("^(?i)(https?://(dx\\.)?doi\\.org/|doi:)", "");
            if (!DOI.matcher(doi).matches()) throw new IllegalArgumentException("DOI invalide (forme attendue : 10.xxxx/…).");
        }
        String langue = vide(m.langue()) == null ? "INCONNUE" : m.langue().trim().toUpperCase(java.util.Locale.ROOT);
        if (!LANGUES.contains(langue)) throw new IllegalArgumentException("Langue inconnue : FR, EN ou INCONNUE.");

        d.setTitre(m.titre().trim());
        d.setAuteurs(liste(m.auteurs()));
        d.setAnnee(m.annee());
        d.setDoi(doi);
        d.setLangue(langue);
        d.setResumeFr(vide(m.resumeFr()));
        d.setResumeEn(vide(m.resumeEn()));
        d.setMotsCles(liste(m.motsCles()));
        historique(d, "METADONNEES_MODIFIEES", "Métadonnées corrigées par un gestionnaire.");
        return documents.save(d);
    }

    /**
     * Prépare un nouveau traitement (après un échec, ou pour relancer l'extraction) : le document repasse
     * « téléversé », puis le traitement asynchrone le reprend et il revient « à vérifier ».
     */
    @Transactional
    public void preparerRetraitement(Long id) {
        Document d = charger(id);
        if (d.getStatut() == Document.StatutDocument.TELEVERSE || d.getStatut() == Document.StatutDocument.EN_TRAITEMENT) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le document est déjà en cours de traitement.");
        }
        if (d.getFichiers() == null || d.getFichiers().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Aucun fichier à traiter pour ce document.");
        }
        String avant = d.getStatut().name();
        d.setStatut(Document.StatutDocument.TELEVERSE);
        historique(d, "RETRAITEMENT", "Nouveau traitement demandé (statut précédent : " + avant + ").");
        documents.save(d);
    }

    /** Suppression complète : passages indexés, pages, références, fiche et fichiers (après validation). */
    @Transactional
    public void supprimer(Long id) {
        Document d = charger(id);
        if (d.getStatut() == Document.StatutDocument.EN_TRAITEMENT) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le document est en cours de traitement : réessayez dans un instant.");
        }
        List<Path> fichiers = new ArrayList<>();
        for (DocumentFichier f : d.getFichiers()) {
            if (f.getCheminFichier() != null) fichiers.add(Paths.get(f.getCheminFichier()).toAbsolutePath().normalize());
        }
        jdbc.update("DELETE FROM document_passages WHERE document_id = ?", id);
        pages.supprimerPagesDocument(id);
        references.deleteByDocumentId(id);
        documents.delete(d);
        apresValidation(() -> fichiers.forEach(DocumentGestionService::effacer));
        log.info("Document {} supprimé ({} fichier(s)).", id, fichiers.size());
    }

    private Document charger(Long id) {
        return documents.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document introuvable : " + id));
    }

    private static void historique(Document d, String etape, String details) {
        DocumentHistorique h = new DocumentHistorique();
        h.setDocument(d);
        h.setEtape(etape);
        h.setDetails(details);
        d.getHistorique().add(h);
    }

    /** « a ; b ;; c » → « a; b; c », null si vide. */
    private static String liste(String s) {
        if (s == null) return null;
        List<String> parts = new ArrayList<>();
        for (String x : s.split(";")) if (!x.isBlank()) parts.add(x.trim());
        return parts.isEmpty() ? null : String.join("; ", parts);
    }

    private static String vide(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static void apresValidation(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }

    private static void effacer(Path p) {
        try {
            Files.deleteIfExists(p);
        } catch (IOException e) {
            log.warn("Fichier du document non supprimé : {}", p, e);
        }
    }
}
