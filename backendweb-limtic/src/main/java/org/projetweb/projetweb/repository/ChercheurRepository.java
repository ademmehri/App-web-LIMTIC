package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Domaine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChercheurRepository extends JpaRepository<Chercheur, Long> {

    Optional<Chercheur> findByTelephone(String telephone);

    boolean existsByTelephone(String telephone);



    List<Chercheur> findByInstitution(String institution);

    List<Chercheur> findByDomainesContaining(Domaine domaine);

    // ✅ Recherche via compte.nom, compte.prenom et domaine.nom
    @Query("SELECT DISTINCT c FROM Chercheur c " +
            "LEFT JOIN c.domaines d " +
            "WHERE LOWER(c.compte.nom) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
            "LOWER(c.compte.prenom) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
            "LOWER(c.institution) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
            "LOWER(d.nom) LIKE LOWER(CONCAT('%', :searchTerm, '%'))")
    List<Chercheur> search(@Param("searchTerm") String searchTerm);

    // ✅ Recherche par nom via le compte lié
    @Query("SELECT c FROM Chercheur c WHERE LOWER(c.compte.nom) LIKE LOWER(CONCAT('%', :nom, '%'))")
    List<Chercheur> findByNomCompte(@Param("nom") String nom);

    Optional<Chercheur> findByCompteId(Long compteId);

    boolean existsByCinHash(String cinHash);

    Optional<Chercheur> findFirstByDirecteurTrue();
}