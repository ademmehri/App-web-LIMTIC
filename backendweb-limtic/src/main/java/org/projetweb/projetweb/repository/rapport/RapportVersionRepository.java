package org.projetweb.projetweb.repository.rapport;

import org.projetweb.projetweb.model.rapport.RapportVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface RapportVersionRepository extends JpaRepository<RapportVersion, Long> {
    List<RapportVersion> findByAnneeOrderByNumeroDesc(Integer annee);

    @Query("select coalesce(max(v.numero), 0) from RapportVersion v where v.annee = :annee")
    int dernierNumero(Integer annee);

    Optional<RapportVersion> findFirstByAnneeAndNatureOrderByNumeroDesc(Integer annee, RapportVersion.Nature nature);
}
