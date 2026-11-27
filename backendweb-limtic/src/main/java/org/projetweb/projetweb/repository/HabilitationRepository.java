package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Habilitation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface HabilitationRepository extends JpaRepository<Habilitation, Long> {
}