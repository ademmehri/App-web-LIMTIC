package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.BudgetRapport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface BudgetRapportRepository extends JpaRepository<BudgetRapport, Long> {
    Optional<BudgetRapport> findByAnneeReference(Integer annee);
}
