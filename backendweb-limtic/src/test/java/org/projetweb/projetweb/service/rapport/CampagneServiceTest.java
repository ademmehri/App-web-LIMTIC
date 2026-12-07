package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.*;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Progression;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.rapport.controles.ControlesRapportService;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;

import java.time.*;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Effets des passages d'étape : historique, verrouillage à la clôture, réouverture, paramètres, « Néant ». */
class CampagneServiceTest {

    static final Compte ADMIN = RegleCampagneTest.ADMIN;
    static final Compte DIRECTEUR = RegleCampagneTest.DIRECTEUR;

    final Map<Integer, CampagneRapport> base = new HashMap<>();
    LignesRapportService lignes;
    ControlesRapportService controles;
    RecapitulatifService recapitulatif;
    final Map<String, Long> valeursRecap = Map.of("theses", 3L);
    WorkflowService workflow;
    CampagneService service;
    List<Progression> progression = RegleCampagneTest.sections("VALIDE");
    long bloquants = 0;

    @BeforeEach
    void preparer() {
        CampagneRapportRepository repo = mock(CampagneRapportRepository.class);
        when(repo.findByAnnee(anyInt())).thenAnswer(i -> Optional.ofNullable(base.get(i.<Integer>getArgument(0))));
        when(repo.findAll()).thenAnswer(i -> new ArrayList<>(base.values()));
        when(repo.existsByAnnee(anyInt())).thenAnswer(i -> base.containsKey(i.<Integer>getArgument(0)));
        when(repo.save(any())).thenAnswer(i -> {
            CampagneRapport c = i.getArgument(0);
            base.put(c.getAnnee(), c);
            return c;
        });
        lignes = mock(LignesRapportService.class);
        Map<String, List<LignesRapportService.Source>> vides = new LinkedHashMap<>();
        Rubriques.ORDRE.forEach(c -> vides.put(c, List.of()));
        when(lignes.toutes(anyInt())).thenReturn(vides);
        when(lignes.sources(anyInt(), anyString())).thenReturn(List.of());
        when(lignes.progression(any(), anyString(), any(), any())).thenAnswer(i -> progression.stream()
                .filter(p -> p.code().equals(i.getArgument(1))).findFirst().orElseThrow());
        controles = mock(ControlesRapportService.class);
        when(controles.bloquants(any())).thenAnswer(i -> bloquants);
        recapitulatif = mock(RecapitulatifService.class);
        when(recapitulatif.calculer(anyInt(), any())).thenReturn(
                new RecapitulatifService.Calcul(Map.of(), valeursRecap, null));
        workflow = mock(WorkflowService.class);
        Clock horloge = Clock.fixed(Instant.parse("2026-11-27T09:00:00Z"), ZoneOffset.UTC);
        service = new CampagneService(repo, lignes, controles, recapitulatif, workflow, mock(HistoriqueLignes.class),
                new JournalRapport(), Optional.of(horloge));
    }

    CampagneRapport existante(EtapeCampagne etape) {
        CampagneRapport c = RegleCampagneTest.campagne(etape, true);
        base.put(2026, c);
        return c;
    }

    @Test
    void creation_en_preparation_avec_les_18_rubriques_et_l_arrete_au_31_octobre() {
        Campagne c = service.creer(2027, ADMIN);
        assertThat(c.statut()).isEqualTo(EtapeCampagne.PREPARATION);
        assertThat(c.arreteBudget()).isEqualTo(LocalDate.of(2027, 10, 31));
        assertThat(base.get(2027).getRubriques()).hasSize(18);
        assertThatThrownBy(() -> service.creer(2027, ADMIN)).hasFieldOrPropertyWithValue("code", "CAMPAGNE_EXISTANTE");
    }

    @Test
    void passage_autorise_ajoute_un_jalon() {
        existante(EtapeCampagne.PREPARATION);
        CampagneDetail d = service.changerEtape(2026, new ChangementEtapeRequest(EtapeCampagne.SAISIE, null, null, null), ADMIN);
        assertThat(d.statut()).isEqualTo(EtapeCampagne.SAISIE);
        assertThat(d.historique()).last().satisfies(j -> {
            assertThat(j.etape()).isEqualTo(EtapeCampagne.SAISIE);
            assertThat(j.force()).isFalse();
        });
        verify(workflow, never()).verrouillerAnnee(anyInt(), any());
    }

    @Test
    void alias_etape_accepte() {
        existante(EtapeCampagne.PREPARATION);
        CampagneDetail d = service.changerEtape(2026, new ChangementEtapeRequest(null, EtapeCampagne.SAISIE, null, false), ADMIN);
        assertThat(d.statut()).isEqualTo(EtapeCampagne.SAISIE);
    }

    @Test
    void passage_refuse_ne_change_rien() {
        CampagneRapport c = existante(EtapeCampagne.REVUE);
        bloquants = 1;
        assertThatThrownBy(() -> service.changerEtape(2026,
                new ChangementEtapeRequest(EtapeCampagne.CLOTUREE, null, "vite", true), DIRECTEUR))
                .isInstanceOf(RegleRapportException.class).hasFieldOrPropertyWithValue("code", "CONDITION_IMPERATIVE");
        assertThat(c.getEtape()).isEqualTo(EtapeCampagne.REVUE);
        verify(workflow, never()).verrouillerAnnee(anyInt(), any());
    }

    @Test
    void passage_force_journalise_avec_motif() {
        existante(EtapeCampagne.SAISIE).setFinSaisie(LocalDate.of(2026, 12, 3));
        progression = RegleCampagneTest.sections("BROUILLON");
        CampagneDetail d = service.changerEtape(2026,
                new ChangementEtapeRequest(EtapeCampagne.REVUE, null, "Revue anticipée", true), DIRECTEUR);
        assertThat(d.historique()).last().satisfies(j -> {
            assertThat(j.force()).isTrue();
            assertThat(j.motif()).isEqualTo("Revue anticipée");
            assertThat(j.auteur()).isEqualTo("Leïla Haddad");
        });
    }

    @Test
    void cloture_verrouille_et_reouverture_deverrouille() {
        CampagneRapport c = existante(EtapeCampagne.REVUE);
        CampagneDetail close = service.changerEtape(2026, new ChangementEtapeRequest(EtapeCampagne.CLOTUREE, null, null, null), ADMIN);
        assertThat(close.verrouillee()).isTrue();
        assertThat(close.cloture()).isEqualTo(LocalDate.of(2026, 11, 27));
        verify(workflow).verrouillerAnnee(2026, ADMIN);
        // le récapitulatif est figé à la clôture (valeurs N-1 de la campagne suivante)
        verify(recapitulatif).figer(c, valeursRecap);

        assertThatThrownBy(() -> service.modifierParametres(2026, new Parametres(null, null, null, null, null, null, null), ADMIN))
                .isInstanceOf(RegleRapportException.class);

        CampagneDetail rouverte = service.changerEtape(2026,
                new ChangementEtapeRequest(EtapeCampagne.REVUE, null, "Correction F4", null), DIRECTEUR);
        assertThat(rouverte.statut()).isEqualTo(EtapeCampagne.REVUE);
        assertThat(rouverte.cloture()).isNull();
        assertThat(c.getHistorique()).last().satisfies(j -> assertThat(j.getMotif()).isEqualTo("Correction F4"));
        verify(workflow).rouvrirAnnee(2026, DIRECTEUR);
    }

    @Test
    void parametres_dates_dans_l_ordre_et_neant_refuse_si_lignes() {
        existante(EtapeCampagne.PREPARATION);
        assertThatThrownBy(() -> service.modifierParametres(2026, new Parametres(LocalDate.of(2026, 12, 1),
                LocalDate.of(2026, 11, 1), null, null, null, null, null), ADMIN))
                .isInstanceOf(IllegalArgumentException.class);

        when(lignes.sources(2026, "F10")).thenReturn(List.of(mock(LignesRapportService.Source.class)));
        assertThatThrownBy(() -> service.marquerNeant(2026, "F10", true, null, ADMIN))
                .hasFieldOrPropertyWithValue("code", "NEANT_REFUSE");
        service.marquerNeant(2026, "F11", true, "Aucune obtention", ADMIN);
        assertThat(base.get(2026).estNeant("F11")).isTrue();
    }

    // ── Reprise des données ──

    @SuppressWarnings("unchecked")
    private void fichesEnBase(List<org.projetweb.projetweb.model.Chercheur> chercheurs) throws Exception {
        jakarta.persistence.EntityManager em = mock(jakarta.persistence.EntityManager.class);
        when(em.createQuery(anyString(), any(Class.class))).thenAnswer(inv -> {
            jakarta.persistence.TypedQuery<Object> q = mock(jakarta.persistence.TypedQuery.class);
            when(q.setParameter(anyString(), any())).thenReturn(q);
            String jpql = inv.getArgument(0);
            when(q.getResultList()).thenReturn(jpql.contains("Chercheur") ? new ArrayList<>(chercheurs) : new ArrayList<>());
            return q;
        });
        var champ = CampagneService.class.getDeclaredField("em");
        champ.setAccessible(true);
        champ.set(service, em);
    }

    @Test
    void premiere_campagne_la_reprise_rattache_les_fiches_actives_creees_avant() throws Exception {
        existante(EtapeCampagne.PREPARATION);
        var sonia = org.projetweb.projetweb.model.Chercheur.builder().id(7L).build();
        sonia.setAnneeReference(2025);
        sonia.setStatutValidation(org.projetweb.projetweb.model.enums.StatutValidation.VALIDE);
        fichesEnBase(List.of(sonia));

        Reprise apercu = service.reprendre(2026, true, ADMIN);
        assertThat(apercu.elements().get(0).nombre()).isEqualTo(1);
        assertThat(sonia.getAnneeReference()).isEqualTo(2025);

        service.reprendre(2026, false, ADMIN);
        assertThat(sonia.getAnneeReference()).isEqualTo(2026);
        assertThat(sonia.getStatutValidation()).isEqualTo(org.projetweb.projetweb.model.enums.StatutValidation.BROUILLON);
    }

    @Test
    void sans_campagne_precedente_mais_avec_une_plus_ancienne_la_reprise_est_refusee() throws Exception {
        existante(EtapeCampagne.PREPARATION);
        CampagneRapport ancienne = RegleCampagneTest.campagne(EtapeCampagne.CLOTUREE, true);
        ancienne.setAnnee(2024);
        base.put(2024, ancienne);
        fichesEnBase(List.of());
        assertThatThrownBy(() -> service.reprendre(2026, true, ADMIN)).hasMessageContaining("Aucune campagne 2025");
    }
}
