package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RapportGenereRepository extends JpaRepository<RapportGenere, Long> {
    List<RapportGenere> findByVersionIdOrderByIdAsc(Long versionId);

    List<RapportGenere> findByAnneeOrderByDateDesc(Integer annee);
}
