package org.projetweb.projetweb.service;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RapportLigneRepository extends JpaRepository<RapportLigne, Long> {
    List<RapportLigne> findByAnneeAndCodeOrderByIdAsc(Integer annee, String code);
    List<RapportLigne> findByAnnee(Integer annee);
}
