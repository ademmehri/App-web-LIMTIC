package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.EvenementLigne;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EvenementLigneRepository extends JpaRepository<EvenementLigne, Long> {
    List<EvenementLigne> findByCategorieAndRefIdOrderByDateAscIdAsc(String categorie, Long refId);
    List<EvenementLigne> findByAnneeOrderByDateAscIdAsc(Integer annee);
}
