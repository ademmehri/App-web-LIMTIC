package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Campagne;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CampagneRepository extends JpaRepository<Campagne, Long> {
    Optional<Campagne> findByAnnee(Integer annee);
    List<Campagne> findAllByOrderByAnneeDesc();
}
