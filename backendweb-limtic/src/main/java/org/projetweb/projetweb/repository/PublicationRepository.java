package org.projetweb.projetweb.repository;

import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Repository
public interface PublicationRepository
        extends JpaRepository<Publication, Long>, JpaSpecificationExecutor<Publication> {

    // Utilisé par ReindexationRunner (module IA) : ne pas supprimer.
    List<Publication> findByStatut(StatutPublication statut);

    List<Publication> findByStatutOrderByDateCreationDesc(StatutPublication statut);

    List<Publication> findByCompteId(Long compteId);

    long countByJournalId(Long journalId);

    long countByConferenceId(Long conferenceId);

    List<Publication> findByDoiIgnoreCase(String doi);

    List<Publication> findByTitreNormalise(String titreNormalise);

    List<Publication> findByTitreNormaliseIsNull();

    boolean existsByDoiIgnoreCase(String doi);

    boolean existsByDoiIgnoreCaseAndIdNot(String doi, Long id);

    // Les ManyToOne sont chargés d'emblée (évite le N+1) ; les collections le sont par lots (@BatchSize).
    @Override
    @EntityGraph(attributePaths = {"compte", "journal", "conference"})
    Page<Publication> findAll(Specification<Publication> spec, Pageable pageable);

    @Override
    @EntityGraph(attributePaths = {"compte", "journal", "conference"})
    List<Publication> findAll(Specification<Publication> spec, Sort sort);

    // ─── Rattrapage des lignes antérieures au workflow (voir PublicationDataInitializer) ───

    @Transactional
    @Modifying
    @Query("update Publication p set p.statutValidation = :sv " +
            "where p.statutValidation is null and p.statut = :statut")
    int rattraperStatutValidation(@Param("sv") StatutValidation sv,
                                  @Param("statut") StatutPublication statut);

    @Transactional
    @Modifying
    @Query("update Publication p set p.statutValidation = :sv, p.motifRejet = :motif " +
            "where p.statutValidation is null and p.statut = :statut")
    int rattraperRejetees(@Param("sv") StatutValidation sv,
                          @Param("statut") StatutPublication statut,
                          @Param("motif") String motif);

    @Transactional
    @Modifying
    @Query("update Publication p set p.typePublication = org.projetweb.projetweb.model.enums.TypePublication.ARTICLE_JOURNAL " +
            "where p.typePublication is null")
    int rattraperTypes();

    @Transactional
    @Modifying
    @Query("update Publication p set p.anneeReference = p.anneePublication where p.anneeReference is null")
    int rattraperAnneeReference();
}
