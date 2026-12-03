package org.projetweb.projetweb.runner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.RegleIndexation;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.repository.RegleIndexationRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.projetweb.projetweb.service.TitreNormaliseur;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Au démarrage :
 * 1. rattrape les publications créées avant le workflow (statut_validation, type, année de référence,
 *    titre normalisé NULL) pour que les publications déjà PUBLIEE restent publiées ;
 * 2. initialise la table configurable indexation -> « impactée » si elle est vide.
 * Idempotent : ne touche que les lignes encore vides.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PublicationDataInitializer implements CommandLineRunner {

    private final PublicationRepository publicationRepository;
    private final RegleIndexationRepository regleRepository;
    private final JdbcTemplate jdbc;
    private final PlatformTransactionManager transactionManager;

    @Override
    public void run(String... args) {
        retirerAncienneContrainteStatut();

        int valides = publicationRepository.rattraperStatutValidation(
                StatutValidation.VALIDE, StatutPublication.PUBLIEE);
        int soumises = publicationRepository.rattraperStatutValidation(
                StatutValidation.SOUMIS, StatutPublication.EN_ATTENTE);
        int rejetees = publicationRepository.rattraperRejetees(
                StatutValidation.BROUILLON, StatutPublication.REJETEE, Publication.MOTIF_REJET_HISTORIQUE);
        int brouillons = publicationRepository.rattraperStatutValidation(
                StatutValidation.BROUILLON, StatutPublication.BROUILLON);
        int types = publicationRepository.rattraperTypes();
        int annees = publicationRepository.rattraperAnneeReference();
        normaliserTitres();

        if (valides + soumises + rejetees + brouillons + types + annees > 0) {
            log.info("Publications rattrapées : {} validées, {} soumises, {} rejetées, {} brouillons, "
                    + "{} types (ARTICLE_JOURNAL par défaut), {} années de référence.",
                    valides, soumises, rejetees, brouillons, types, annees);
        }

        if (regleRepository.count() == 0) {
            // Règle par défaut à confirmer avec l'encadrant (question II-1) : modifiable via
            // PUT /api/admin/publications/regles-indexation.
            regleRepository.saveAll(List.of(
                    regle(Indexation.WOS_JCR, true),
                    regle(Indexation.SCOPUS, false),
                    regle(Indexation.AUTRES, false),
                    regle(Indexation.AUCUNE, false)));
            log.info("Table regles_indexation initialisée (WOS_JCR = impactée).");
        }
    }

    /** H-08 : calcule le titre normalisé des publications existantes (détection des doublons). */
    private void normaliserTitres() {
        new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                publicationRepository.findByTitreNormaliseIsNull().forEach(p ->
                        p.setTitreNormalise(TitreNormaliseur.normaliser(p.getTitre()))));
    }

    /**
     * Hibernate 6 crée une contrainte CHECK sur les colonnes enum ; ddl-auto=update ne la modifie
     * jamais. Sur une base existante, la valeur BROUILLON serait donc refusée : on retire l'ancienne
     * contrainte (PostgreSQL). Sans effet sur une base neuve ou si la contrainte inclut déjà BROUILLON.
     */
    private void retirerAncienneContrainteStatut() {
        try {
            List<String> noms = jdbc.queryForList(
                    "select conname from pg_constraint "
                            + "where conrelid = 'publications'::regclass and contype = 'c' "
                            + "and pg_get_constraintdef(oid) like '%EN_ATTENTE%' "
                            + "and pg_get_constraintdef(oid) not like '%BROUILLON%'",
                    String.class);
            for (String nom : noms) {
                if (nom.contains("\"")) continue;
                jdbc.execute("alter table publications drop constraint \"" + nom + "\"");
                log.info("Ancienne contrainte CHECK du statut supprimée : {}", nom);
            }
        } catch (Exception e) {
            log.warn("Vérification de la contrainte CHECK du statut ignorée : {}", e.getMessage());
        }
    }

    private RegleIndexation regle(Indexation indexation, boolean impactee) {
        return RegleIndexation.builder().indexation(indexation).impactee(impactee).build();
    }
}
