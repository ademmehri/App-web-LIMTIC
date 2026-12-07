package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.rapport.GardeCampagne;
import org.projetweb.projetweb.service.rapport.HistoriqueLignes;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** F3 : un chercheur est propriétaire de sa propre fiche (il la voit dans le rapport et la soumet), pas de celle des autres. */
class ProprieteFicheChercheurTest {

    @Test
    void unChercheurEstAuteurDeSaFicheSeulement() {
        Compte compteSonia = Compte.builder().id(10L).email("sonia@x.tn").role(Role.ROLE_MODERATEUR).build();
        Chercheur sonia = Chercheur.builder().id(1L).compte(compteSonia).build();
        sonia.setCreePar("admin@x.tn");
        Chercheur nadia = Chercheur.builder().id(2L).build();
        nadia.setCreePar("admin@x.tn");

        ChercheurRepository repo = mock(ChercheurRepository.class);
        when(repo.findByCompteId(10L)).thenReturn(Optional.of(sonia));
        WorkflowService w = new WorkflowService(repo, mock(GardeCampagne.class), mock(HistoriqueLignes.class), mock(AuditService.class));

        assertThat(w.estAuteur(sonia, compteSonia)).isTrue();
        assertThat(w.estAuteur(nadia, compteSonia)).isFalse();
    }
}
