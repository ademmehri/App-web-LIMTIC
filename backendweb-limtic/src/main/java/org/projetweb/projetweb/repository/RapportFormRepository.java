package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.RapportForm;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RapportFormRepository extends JpaRepository<RapportForm, Long> {
    Optional<RapportForm> findByAnneeAndCode(Integer annee, String code);
    List<RapportForm> findByAnnee(Integer annee);
}
