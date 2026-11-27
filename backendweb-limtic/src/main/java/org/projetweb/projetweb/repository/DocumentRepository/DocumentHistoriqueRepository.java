
package org.projetweb.projetweb.repository.DocumentRepository;

import org.projetweb.projetweb.model.DocumentModel.DocumentHistorique;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DocumentHistoriqueRepository extends JpaRepository<DocumentHistorique, Long> {

    List<DocumentHistorique> findByDocumentIdOrderByDateEtapeAsc(Long documentId);
}
