package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.RapportFichier;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RapportFichierRepository extends JpaRepository<RapportFichier, Long> {
    List<RapportFichier> findByVersionId(Long versionId);
}
