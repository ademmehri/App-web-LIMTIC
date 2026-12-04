package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.rapport.controles.ControlesRapportService;
import org.projetweb.projetweb.service.rapport.controles.ControlesStandard;
import org.projetweb.projetweb.service.rapport.controles.ExtracteurChiffresBilan;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Clock;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** PATCH …/checks/{id}/ignore : avertissements seulement, motif de 10 caractères, rétablissement, campagne ouverte. */
class IgnorerControleTest {

    JeuFictif jeu;
    RapportService service;

    @BeforeEach
    void preparer() {
        jeu = new JeuFictif();
        jeu.site("F7", "titre", "Même titre");
        jeu.site("F7", "titre", "même titre");
        CampagneService campagnes = mock(CampagneService.class);
        when(campagnes.exiger(anyInt())).thenReturn(jeu.campagne);
        when(campagnes.etat(anyInt(), isNull())).thenAnswer(i ->
                new CampagneService.Etat(jeu.campagne, jeu.lignes, List.of(), jeu.contexte(null, null), 0));
        ControlesRapportService controles = new ControlesRapportService(List.of(
                new ControlesStandard.Doublon(), new ControlesStandard.RubriqueVide()));
        service = new RapportService(mock(LignesRapportService.class), campagnes, mock(WorkflowService.class), controles,
                new ExtracteurChiffresBilan(p -> "[]", false, 10, Clock.systemUTC()), new JournalRapport(),
                mock(PlatformTransactionManager.class), Optional.empty());
    }

    @Test
    void avertissement_ignore_puis_retabli() {
        var d = service.ignorerControle(2026, "DOUBLON:F7", "Deux éditions distinctes du même ouvrage", RegleCampagneTest.ADMIN);
        assertThat(d.resultats().stream().filter(r -> r.id().equals("DOUBLON:F7")).findFirst().orElseThrow().etat())
                .isEqualTo("IGNORE");
        assertThat(jeu.campagne.getControlesIgnores()).singleElement()
                .satisfies(i -> assertThat(i.getPar()).isEqualTo("A Admin"));

        d = service.ignorerControle(2026, "DOUBLON:F7", null, RegleCampagneTest.ADMIN);
        assertThat(d.resultats().stream().filter(r -> r.id().equals("DOUBLON:F7")).findFirst().orElseThrow().etat())
                .isEqualTo("ECHEC");
        assertThat(jeu.campagne.getControlesIgnores()).isEmpty();
    }

    @Test
    void refus_bloquant_motif_court_controle_inconnu_et_campagne_cloturee() {
        assertThatThrownBy(() -> service.ignorerControle(2026, "RUBRIQUE_VIDE:F10", "Pas de brevet cette année", RegleCampagneTest.ADMIN))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.ignorerControle(2026, "DOUBLON:F7", "court", RegleCampagneTest.ADMIN))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("10 caractères");
        assertThatThrownBy(() -> service.ignorerControle(2026, "DOUBLON:F3", "motif assez long", RegleCampagneTest.ADMIN))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.ignorerControle(2026, "INCONNU", "motif assez long", RegleCampagneTest.ADMIN))
                .isInstanceOf(ResourceNotFoundException.class);
        jeu.campagne.setEtape(EtapeCampagne.CLOTUREE);
        assertThatThrownBy(() -> service.ignorerControle(2026, "DOUBLON:F7", "motif assez long", RegleCampagneTest.ADMIN))
                .isInstanceOf(RegleRapportException.class);
    }
}
