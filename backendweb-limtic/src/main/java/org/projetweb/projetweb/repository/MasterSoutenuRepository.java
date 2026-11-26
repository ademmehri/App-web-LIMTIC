package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.MasterSoutenu;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MasterSoutenuRepository extends JpaRepository<MasterSoutenu, Long> {
    boolean existsByEtudiantId(Long etudiantId);
    List<MasterSoutenu> findByEncadrants_Id(Long chercheurId);
}