package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface ProjectRepository extends JpaRepository<Project, Long> {
    List<Project> findByFeaturedTrue();

    /** Projets publiés : validés, verrouillés, ou antérieurs à la validation (statut vide). */
    @Query("select count(p) from Project p where p.statutValidation is null"
            + " or p.statutValidation in (org.projetweb.projetweb.model.enums.StatutValidation.VALIDE,"
            + " org.projetweb.projetweb.model.enums.StatutValidation.VERROUILLE)")
    long countPublies();
}
