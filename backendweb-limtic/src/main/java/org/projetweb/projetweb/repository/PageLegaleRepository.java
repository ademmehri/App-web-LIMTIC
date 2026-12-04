package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.PageLegale;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PageLegaleRepository extends JpaRepository<PageLegale, String> {
}
