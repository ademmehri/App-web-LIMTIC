package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Conference;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ConferenceRepository extends JpaRepository<Conference, Long> {

    Optional<Conference> findByNomIgnoreCase(String nom);

    boolean existsByNomIgnoreCaseAndIdNot(String nom, Long id);

    Page<Conference> findByNomContainingIgnoreCaseOrAcronymeContainingIgnoreCase(String nom, String acronyme, Pageable pageable);

    List<Conference> findTop10ByNomContainingIgnoreCaseOrderByNomAsc(String nom);
}
