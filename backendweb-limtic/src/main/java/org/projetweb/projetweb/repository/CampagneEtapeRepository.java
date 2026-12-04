package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.CampagneEtape;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CampagneEtapeRepository extends JpaRepository<CampagneEtape, Long> {
    List<CampagneEtape> findByAnneeOrderByDateAsc(Integer annee);
}
