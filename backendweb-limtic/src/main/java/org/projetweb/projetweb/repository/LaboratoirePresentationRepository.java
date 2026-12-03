package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.LaboratoirePresentation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface LaboratoirePresentationRepository extends JpaRepository<LaboratoirePresentation, Long> {
}
