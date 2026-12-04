package org.projetweb.projetweb.repository.audit;

import org.projetweb.projetweb.model.audit.AuditLog;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long>, JpaSpecificationExecutor<AuditLog> {

    /** L'élément n'existe plus : ses entrées ne renvoient plus d'identifiant. */
    @Modifying
    @Query("update AuditLog a set a.elementSupprime = true where a.type = :type and a.elementId = :id")
    int marquerSupprime(@Param("type") TypeAudit type, @Param("id") String id);

    /** Entrée précédente du même élément (date « avant » du détail). */
    Optional<AuditLog> findFirstByTypeAndElementIdAndDateBeforeOrderByDateDesc(TypeAudit type, String elementId, Instant date);

    /** Utilisateurs présents dans le journal : e-mail, dernier nom connu, rôle. */
    @Query("select a.email, max(a.auteurNom), max(a.role) from AuditLog a where a.email is not null group by a.email order by max(a.auteurNom)")
    List<Object[]> utilisateurs();

    boolean existsByRole(String role);
}
