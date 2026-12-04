package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.TelechargementRapport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TelechargementRapportRepository extends JpaRepository<TelechargementRapport, Long> {
    List<TelechargementRapport> findByFichierIdOrderByLeDesc(Long fichierId);
    long countByFichierId(Long fichierId);
    boolean existsByFichierIdAndParEmailIgnoreCase(Long fichierId, String email);
}
