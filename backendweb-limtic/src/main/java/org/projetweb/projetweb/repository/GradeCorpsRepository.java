package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.GradeCorps;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface GradeCorpsRepository extends JpaRepository<GradeCorps, Long> {
    Optional<GradeCorps> findByGradeIgnoreCase(String grade);
}