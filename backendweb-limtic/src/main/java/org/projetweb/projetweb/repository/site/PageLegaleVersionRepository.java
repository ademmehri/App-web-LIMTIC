package org.projetweb.projetweb.repository.site;

import org.projetweb.projetweb.model.site.PageLegaleVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PageLegaleVersionRepository extends JpaRepository<PageLegaleVersion, Long> {

    List<PageLegaleVersion> findByCodeOrderByPublieeLeDescIdDesc(String code);

    Optional<PageLegaleVersion> findFirstByCodeOrderByPublieeLeDescIdDesc(String code);
}
