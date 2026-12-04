package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.LigneRapport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LigneRapportRepository extends JpaRepository<LigneRapport, Long> {
    List<LigneRapport> findByAnneeReferenceAndSection(Integer annee, String section);
}
