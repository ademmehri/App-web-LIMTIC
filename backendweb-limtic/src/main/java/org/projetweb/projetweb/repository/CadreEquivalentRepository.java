package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.CadreEquivalent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CadreEquivalentRepository extends JpaRepository<CadreEquivalent, Long> {
    boolean existsByCinHash(String cinHash);
}