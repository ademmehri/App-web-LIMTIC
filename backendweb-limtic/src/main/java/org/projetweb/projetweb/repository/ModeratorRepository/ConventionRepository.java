
package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConventionRepository extends JpaRepository<Convention, Long> {

    List<Convention> findAllByOrderByAnneeDesc();

    Optional<Convention> findByReference(String reference);

    boolean existsByReference(String reference);
}
