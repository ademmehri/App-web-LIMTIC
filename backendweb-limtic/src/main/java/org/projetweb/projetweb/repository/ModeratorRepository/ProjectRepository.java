package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProjectRepository extends JpaRepository<Project, Long> {
    List<Project> findByFeaturedTrue();
}