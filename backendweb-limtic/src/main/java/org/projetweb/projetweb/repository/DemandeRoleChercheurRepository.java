package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.DemandeRoleChercheur;
import org.projetweb.projetweb.model.enums.StatutDemandeRole;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DemandeRoleChercheurRepository extends JpaRepository<DemandeRoleChercheur, Long> {

    Optional<DemandeRoleChercheur> findFirstByCompteIdOrderByDateDemandeDescIdDesc(Long compteId);

    boolean existsByCompteIdAndStatut(Long compteId, StatutDemandeRole statut);

    @EntityGraph(attributePaths = "compte")
    List<DemandeRoleChercheur> findByStatutOrderByDateDemandeAsc(StatutDemandeRole statut);

    @EntityGraph(attributePaths = "compte")
    List<DemandeRoleChercheur> findAllByOrderByDateDemandeDesc();

    long countByStatut(StatutDemandeRole statut);
}
