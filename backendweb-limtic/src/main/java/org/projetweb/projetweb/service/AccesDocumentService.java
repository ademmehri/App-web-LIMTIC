package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.List;

/**
 * Droits sur les documents dans l'espace de gestion : l'administration et la direction gèrent tous
 * les documents ; un chercheur, seulement ceux qu'il a téléversés. Les auteurs extraits du PDF ne donnent
 * aucun droit, car l'extraction peut se tromper. Un document qu'on ne peut pas gérer répond 404 :
 * on ne révèle même pas qu'il existe.
 * Le site public (fiche, recherche, téléchargement d'un document public) suit ses propres règles de visibilité.
 */
@Service
public class AccesDocumentService {

    private final DocumentRepository documents;

    public AccesDocumentService(DocumentRepository documents) {
        this.documents = documents;
    }

    public static boolean peutGerer(Document d, Compte compte) {
        if (compte == null || d == null) return false;
        if (ProprieteContenuService.estStaff(compte)) return true;
        return d.getDeposantId() != null && d.getDeposantId().equals(compte.getId());
    }

    /** Le document, s'il existe et si le compte peut le gérer ; sinon 404. */
    @Transactional(readOnly = true)
    public Document verifier(Long id, Compte compte) {
        return documents.findById(id)
                .filter(d -> peutGerer(d, compte))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document introuvable."));
    }

    /** Liste de l'espace de gestion, du plus récent au plus ancien. */
    @Transactional(readOnly = true)
    public List<Document> liste(Compte compte) {
        if (compte == null) return List.of();
        List<Document> tous = ProprieteContenuService.estStaff(compte)
                ? documents.findAll()
                : documents.findByDeposantId(compte.getId());
        return tous.stream()
                .sorted(Comparator.comparing(Document::getDateCreation, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** Même règle, paginée dans la requête (le total ne compte que les documents visibles). */
    @Transactional(readOnly = true)
    public Page<Document> page(Compte compte, Pageable pageable) {
        if (compte == null) return Page.empty(pageable);
        return ProprieteContenuService.estStaff(compte)
                ? documents.findAll(pageable)
                : documents.findByDeposantId(compte.getId(), pageable);
    }
}
