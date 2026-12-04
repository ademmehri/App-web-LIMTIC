package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.ResumeRapport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ResumeRapportRepository extends JpaRepository<ResumeRapport, Long> {
    Optional<ResumeRapport> findByAnneeReference(Integer annee);
}
