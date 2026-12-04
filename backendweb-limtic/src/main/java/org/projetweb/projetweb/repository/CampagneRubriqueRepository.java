package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.CampagneRubrique;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CampagneRubriqueRepository extends JpaRepository<CampagneRubrique, Long> {
    List<CampagneRubrique> findByAnnee(Integer annee);
}
