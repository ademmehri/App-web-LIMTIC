package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.RubriqueCampagne;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.rapport.controles.ControlesRapportService;
import org.projetweb.projetweb.service.rapport.controles.ExtracteurChiffresBilan;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Le responsable désigné d'une rubrique en voit toutes les lignes. */
class ResponsableRubriqueTest {

    @Test
    void leResponsableEstReconnuParLIdentifiantDeSaFiche() {
        WorkflowService workflow = mock(WorkflowService.class);
        Compte sonia = Compte.builder().id(10L).email("sonia@x.tn").role(Role.ROLE_MODERATEUR).build();
        Compte nadia = Compte.builder().id(11L).email("nadia@x.tn").role(Role.ROLE_MODERATEUR).build();
        when(workflow.chercheurDe(any())).thenAnswer(i -> {
            Compte c = i.getArgument(0);
            return Optional.of(c.getId() == 10L ? 1L : 2L);
        });
        RapportService service = new RapportService(mock(LignesRapportService.class), mock(CampagneService.class), workflow,
                new ControlesRapportService(List.of()), new ExtracteurChiffresBilan(p -> "[]", false, 10, Clock.systemUTC()),
                new JournalRapport(), mock(PlatformTransactionManager.class), Optional.empty());

        CampagneRapport campagne = new CampagneRapport();
        campagne.setRubriques(new ArrayList<>(List.of(
                new RubriqueCampagne("F3", "sonia belkadhi", "belkadhi-sonia-1", false, null),
                new RubriqueCampagne("F5", "Administration du laboratoire", null, false, null))));

        assertThat(service.estResponsable(campagne, "F3", sonia)).isTrue();
        assertThat(service.estResponsable(campagne, "F3", nadia)).isFalse();
        assertThat(service.estResponsable(campagne, "F5", sonia)).isFalse();
    }
}
