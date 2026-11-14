package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.News;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NewsRepository extends JpaRepository<News, Long> {
}