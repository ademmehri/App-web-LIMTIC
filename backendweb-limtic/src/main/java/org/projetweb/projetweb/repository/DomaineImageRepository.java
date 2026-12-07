package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.DomaineImage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DomaineImageRepository extends JpaRepository<DomaineImage, Long> {

    List<DomaineImage> findByDomaineIdOrderByOrdreAsc(Long domaineId);
}
