package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Journal;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface JournalRepository extends JpaRepository<Journal, Long> {

    Optional<Journal> findByNomIgnoreCase(String nom);

    boolean existsByNomIgnoreCaseAndIdNot(String nom, Long id);

    Page<Journal> findByNomContainingIgnoreCaseOrIssnContainingIgnoreCase(String nom, String issn, Pageable pageable);

    List<Journal> findTop10ByNomContainingIgnoreCaseOrderByNomAsc(String nom);
}
