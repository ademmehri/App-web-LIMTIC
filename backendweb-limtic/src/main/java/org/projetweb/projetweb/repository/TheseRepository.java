package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.These;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TheseRepository extends JpaRepository<These, Long> {
    boolean existsByDoctorantId(Long doctorantId);
    List<These> findByEncadrants_Id(Long chercheurId);
}