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

    /** Lettres accentuées et leur équivalent sans accent, caractère pour caractère (fonction SQL translate). */
    String AVEC_ACCENTS = "àáâãäåçèéêëìíîïñòóôõöùúûüýÿœæ";
    String SANS_ACCENTS = "aaaaaaceeeeiiiinooooouuuuyyoa";

    /** Minuscules sans accents, comme la recherche ci-dessous (« Réseaux » → « reseaux »). */
    static String sansAccents(String s) {
        StringBuilder b = new StringBuilder();
        for (char ch : s.toLowerCase(java.util.Locale.ROOT).toCharArray()) {
            int i = AVEC_ACCENTS.indexOf(ch);
            b.append(i >= 0 ? SANS_ACCENTS.charAt(i) : ch);
        }
        return b.toString();
    }

    /** Titre, résumé, auteur ou mot-clé, sans tenir compte des majuscules ni des accents. */
    default List<Publication> rechercherParMotCle(String motCle) {
        return rechercherSansAccents(sansAccents(motCle.trim()), AVEC_ACCENTS, SANS_ACCENTS);
    }

    @Query("SELECT DISTINCT p FROM Publication p JOIN p.compte c LEFT JOIN p.motsCles mc WHERE " +
            "cast(function('translate', LOWER(p.titre), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%') OR " +
            "cast(function('translate', LOWER(p.resume), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%') OR " +
            "cast(function('translate', LOWER(c.nom), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%') OR " +
            "cast(function('translate', LOWER(c.prenom), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%') OR " +
            "cast(function('translate', LOWER(CONCAT(c.nom, ' ', c.prenom)), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%') OR " +
            "cast(function('translate', LOWER(CONCAT(c.prenom, ' ', c.nom)), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%') OR " +
            "cast(function('translate', LOWER(mc), :avec, :sans) as String) LIKE CONCAT('%', :motCle, '%')")
    List<Publication> rechercherSansAccents(@Param("motCle") String motCle, @Param("avec") String avec,
                                            @Param("sans") String sans);

    // Recherche par année
    List<Publication> findByAnneePublication(int annee);

    // Recherche par DOI
    boolean existsByDoi(String doi);

    // Publications publiées uniquement (accès public)
    List<Publication> findByStatutOrderByDateCreationDesc(StatutPublication statut);
}