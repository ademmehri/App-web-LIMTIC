package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.RegleIndexation;
import org.projetweb.projetweb.model.enums.Indexation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface RegleIndexationRepository extends JpaRepository<RegleIndexation, Long> {

    Optional<RegleIndexation> findByIndexation(Indexation indexation);
}
