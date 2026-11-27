package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;


import java.util.List;
import java.util.Optional;

@Repository
public interface CompteRepository extends JpaRepository<Compte, Long> {

    Optional<Compte> findByEmail(String email);

    boolean existsByEmail(String email);

    List<Compte> findByRole(Role role);

    List<Compte> findByActif(boolean actif);

    boolean existsByRoleIn(java.util.Collection<Role> roles);

    boolean existsByRoleAndActifTrue(Role role);
    // ── NOUVEAU — évite le LazyInitializationException sur domainesInterets ──
    @Query("SELECT c FROM Compte c LEFT JOIN FETCH c.domainesInterets WHERE c.email = :email")
    Optional<Compte> findByEmailAvecDomaines(@Param("email") String email);
}
