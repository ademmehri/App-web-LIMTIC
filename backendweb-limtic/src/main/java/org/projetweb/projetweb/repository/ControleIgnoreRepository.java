package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.ControleIgnore;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ControleIgnoreRepository extends JpaRepository<ControleIgnore, Long> {
    List<ControleIgnore> findByAnnee(Integer annee);
    Optional<ControleIgnore> findByAnneeAndControleId(Integer annee, String controleId);
}
