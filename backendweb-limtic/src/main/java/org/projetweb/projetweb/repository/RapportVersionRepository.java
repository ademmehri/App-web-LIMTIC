package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.RapportVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RapportVersionRepository extends JpaRepository<RapportVersion, Long> {
    List<RapportVersion> findByAnneeOrderByNumeroDesc(Integer annee);
    long countByAnnee(Integer annee);
}
