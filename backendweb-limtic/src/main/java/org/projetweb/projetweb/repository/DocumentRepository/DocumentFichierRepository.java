
package org.projetweb.projetweb.repository.DocumentRepository;

import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface DocumentFichierRepository extends JpaRepository<DocumentFichier, Long> {

    Optional<DocumentFichier> findBySha256(String sha256);

    boolean existsBySha256(String sha256);
}
