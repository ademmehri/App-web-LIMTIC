package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PublicationRepository extends JpaRepository<Publication, Long> {

    // Recherche par statut (utilisé par l'admin et le modérateur)
    List<Publication> findByStatut(StatutPublication statut);

    long countByStatut(StatutPublication statut);

    // Recherche par compte (toutes les publications d'un utilisateur)
    List<Publication> findByCompteId(Long compteId);

    @Query("SELECT DISTINCT p FROM Publication p JOIN p.compte c LEFT JOIN p.motsCles mc WHERE " +
            "LOWER(p.titre)  LIKE LOWER(CONCAT('%', :motCle, '%')) OR " +
            "LOWER(p.resume) LIKE LOWER(CONCAT('%', :motCle, '%')) OR " +
            "LOWER(c.nom)    LIKE LOWER(CONCAT('%', :motCle, '%')) OR " +
            "LOWER(c.prenom) LIKE LOWER(CONCAT('%', :motCle, '%')) OR " +
            "LOWER(CONCAT(c.nom, ' ', c.prenom)) LIKE LOWER(CONCAT('%', :motCle, '%')) OR " +
            "LOWER(CONCAT(c.prenom, ' ', c.nom)) LIKE LOWER(CONCAT('%', :motCle, '%')) OR " +
            "LOWER(mc)       LIKE LOWER(CONCAT('%', :motCle, '%'))")
    List<Publication> rechercherParMotCle(@Param("motCle") String motCle);

    // Recherche par année
    List<Publication> findByAnneePublication(int annee);

    // Recherche par DOI
    boolean existsByDoi(String doi);

    // Publications publiées uniquement (accès public)
    List<Publication> findByStatutOrderByDateCreationDesc(StatutPublication statut);
}