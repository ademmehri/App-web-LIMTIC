package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CampagneRapportRepository extends JpaRepository<CampagneRapport, Long> {
    Optional<CampagneRapport> findByAnnee(Integer annee);
    boolean existsByAnnee(Integer annee);
    List<CampagneRapport> findAllByOrderByAnneeDesc();
}
