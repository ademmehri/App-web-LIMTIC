
package org.projetweb.projetweb.repository.DocumentRepository;

import org.projetweb.projetweb.model.DocumentModel.Document;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DocumentRepository extends JpaRepository<Document, Long> {

    List<Document> findByStatut(Document.StatutDocument statut);

    List<Document> findByVisibilite(Document.VisibiliteDocument visibilite);

    /** Documents téléversés par un compte (espace d'un chercheur). */
    List<Document> findByDeposantId(Long deposantId);

    Page<Document> findByDeposantId(Long deposantId, Pageable pageable);
}
