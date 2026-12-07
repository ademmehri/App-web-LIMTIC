package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.MembreDtos.ChercheurListeDto;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.MasterienRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Liste publique des chercheurs et liste de l'espace membres (choix des encadrants). */
class MembresLaboTest {

    @Test
    void lesFichesNonValideesSontProposeesDansLEspaceMembresMaisPasEnPublic() {
        ChercheurRepository repo = mock(ChercheurRepository.class);
        when(repo.findAll()).thenReturn(List.of(
                chercheur(1L, "Trabelsi", StatutValidation.BROUILLON),
                chercheur(2L, "Ammar", StatutValidation.VALIDE),
                chercheur(3L, "Mansour", StatutValidation.SOUMIS)));
        MembrePublicService s = new MembrePublicService(repo, mock(DoctorantRepository.class),
                mock(MasterienRepository.class), mock(DomaineRepository.class), mock(GradeCorpsService.class),
                mock(org.projetweb.projetweb.repository.DomaineSousThemeRepository.class),
                mock(org.projetweb.projetweb.repository.DomaineImageRepository.class));

        assertThat(s.listerChercheurs(null, null, null, null)).extracting(ChercheurListeDto::id).containsExactly(2L);
        assertThat(s.listerChercheursDuLabo()).extracting(ChercheurListeDto::nom)
                .containsExactly("Ammar", "Mansour", "Trabelsi");
    }

    private static Chercheur chercheur(Long id, String nom, StatutValidation statut) {
        Chercheur c = new Chercheur();
        c.setId(id);
        c.setCompte(Compte.builder().id(100 + id).nom(nom).prenom("Prénom").email(nom + "@limtic.tn")
                .role(Role.ROLE_MODERATEUR).actif(true).build());
        c.setStatutValidation(statut);
        return c;
    }
}
