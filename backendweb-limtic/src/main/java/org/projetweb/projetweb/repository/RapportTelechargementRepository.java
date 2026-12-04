package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.RapportTelechargement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RapportTelechargementRepository extends JpaRepository<RapportTelechargement, Long> {
    List<RapportTelechargement> findByFichierIdOrderByLeDesc(Long fichierId);
    boolean existsByFichierIdAndPar(Long fichierId, String par);
}
