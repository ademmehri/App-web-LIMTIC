package org.projetweb.projetweb.service.rapport;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.config.AsyncConfig;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ConventionRepository;
import org.projetweb.projetweb.repository.importation.ImportLotRepository;
import org.projetweb.projetweb.repository.rapport.*;
import org.projetweb.projetweb.service.*;
import org.projetweb.projetweb.service.ModeratorService.ConventionService;
import org.projetweb.projetweb.service.importation.ImportAssistantService;
import org.projetweb.projetweb.service.rapport.controles.*;
import org.projetweb.projetweb.service.rapport.generation.*;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.projetweb.projetweb.service.site.ParametreStore;
import org.projetweb.projetweb.service.site.ParametresService;
import org.springframework.aop.support.AopUtils;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.orm.jpa.support.PersistenceAnnotationBeanPostProcessor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/**
 * Câblage Spring des beans du rapport, de la génération et de l'import (constructeurs, @Lazy, @Async) sur un
 * contexte réel, avec la couche base de données simulée. Vérifie aussi que les 14 contrôles sont détectés.
 */
class CablageRapportTest {

    /** Secret HMAC du test, tiré au hasard (aucun secret écrit dans le dépôt). */
    private static String secretAleatoire() {
        byte[] b = new byte[48];
        new SecureRandom().nextBytes(b);
        return Base64.getEncoder().encodeToString(b);
    }

    @Test
    void contexte_demarre_avec_les_beans_du_rapport() {
        ApplicationContextRunner runner = new ApplicationContextRunner()
                .withPropertyValues("application.jwt.secret" + "=" + secretAleatoire(),
                        "application.upload.rapports-path=target/cablage-rapports")
                .withUserConfiguration(AsyncConfig.class)
                .withBean(PersistenceAnnotationBeanPostProcessor.class)
                .withBean(EntityManagerFactory.class, () -> mock(EntityManagerFactory.class))
                .withBean(PlatformTransactionManager.class, () -> mock(PlatformTransactionManager.class))
                .withBean(ObjectMapper.class, ObjectMapper::new);
        for (Class<?> c : List.<Class<?>>of(CampagneRapportRepository.class, LigneRapportRepository.class,
                EvenementLigneRepository.class, ResumeRapportRepository.class, BudgetRapportRepository.class,
                RapportVersionRepository.class, RapportGenereRepository.class, TelechargementRapportRepository.class,
                ImportLotRepository.class, CompteRepository.class, ConventionRepository.class, WorkflowService.class,
                GradeCorpsService.class, ParametresService.class, ParametreStore.class, ConventionService.class,
                MembreCsvService.class, CinService.class, ChercheurService.class, DoctorantService.class,
                MasterienService.class, CadreEquivalentService.class,
                org.projetweb.projetweb.service.audit.AuditService.class)) {
            runner = enregistrerMock(runner, c);
        }
        for (Class<?> c : List.<Class<?>>of(GardeCampagne.class, HistoriqueLignes.class, JournalRapport.class,
                LignesRapportService.class, CampagneService.class, RapportService.class, FormulairesRapportService.class,
                ControlesRapportService.class, ExtracteurChiffresBilan.class, ControleBilanChiffres.class,
                ControlesStandard.PageDeGarde.class, ControlesStandard.ChampObligatoire.class, ControlesStandard.Cin.class,
                ControlesStandard.PublicationAuteur.class, ControlesStandard.TheseEncadrant.class,
                ControlesStandard.ResumeLongueur.class, ControlesStandard.RubriqueVide.class,
                ControlesStandard.LignesSoumises.class, ControlesStandard.Doublon.class, ControlesStandard.BudgetDepasse.class,
                ControlesStandard.DoctoratDuree.class, ControlesStandard.DatesThese.class, ControlesStandard.Variation.class,
                RecapitulatifService.class, ConstructeurDocument.class, GenerateurWord.class, GenerateurExcel.class,
                GenerateurPdf.class, GenerateurPdfOpenPdf.class, GenerationAsynchrone.class, GenerationService.class,
                StockageRapports.class, TelechargementService.class, ImportAssistantService.class)) {
            runner = runner.withBean(c);
        }
        runner.run(ctx -> {
            assertThat(ctx).hasNotFailed();
            assertThat(ctx.getBean(ControlesRapportService.class).controles()).hasSize(14);
            assertThat(AopUtils.isAopProxy(ctx.getBean(GenerationAsynchrone.class))).isTrue(); // @Async
            Object self = ReflectionTestUtils.getField((Object) org.springframework.test.util.AopTestUtils.<ImportAssistantService>getTargetObject(ctx.getBean(ImportAssistantService.class)), "self");
            assertThat(self).isNotNull();
        });
    }

    private static <T> ApplicationContextRunner enregistrerMock(ApplicationContextRunner r, Class<T> c) {
        return r.withBean(c, () -> mock(c));
    }
}
