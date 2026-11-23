
package org.projetweb.projetweb.repository.DocumentRepository;

import org.projetweb.projetweb.model.DocumentModel.DocumentPage;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DocumentPageRepository
        extends JpaRepository<DocumentPage, Long> {

    List<DocumentPage> findByDocumentIdOrderByNumeroPageAsc(Long documentId);

    @Modifying
    @Query("DELETE FROM DocumentPage p WHERE p.document.id = :documentId")
    void supprimerPagesDocument(@Param("documentId") Long documentId);
}
