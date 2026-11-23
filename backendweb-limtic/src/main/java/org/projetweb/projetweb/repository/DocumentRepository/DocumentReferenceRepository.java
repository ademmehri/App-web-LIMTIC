package org.projetweb.projetweb.repository.DocumentRepository;

import org.projetweb.projetweb.model.DocumentModel.DocumentReference;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface DocumentReferenceRepository extends JpaRepository<DocumentReference, Long> {
    List<DocumentReference> findByDocumentIdOrderByOrdreReferenceAsc(Long documentId);

    @Modifying
    @Query("DELETE FROM DocumentReference r WHERE r.document.id = :id")
    void deleteByDocumentId(@Param("id") Long id);
}
