package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long>, JpaSpecificationExecutor<AuditLog> {

    List<AuditLog> findTop20ByOrderByDateDesc();

    @Query("SELECT DISTINCT a.email, a.auteur, a.role FROM AuditLog a WHERE a.email IS NOT NULL ORDER BY a.auteur")
    List<Object[]> findDistinctUtilisateurs();
}
