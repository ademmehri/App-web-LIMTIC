package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.DomaineSousTheme;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DomaineSousThemeRepository extends JpaRepository<DomaineSousTheme, Long> {

    List<DomaineSousTheme> findByDomaineIdOrderByOrdreAsc(Long domaineId);
}
