package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.HomeContent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface HomeContentRepository extends JpaRepository<HomeContent, Long> {
    Optional<HomeContent> findBySectionKey(String sectionKey);
}