package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.LigneRapport;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** BUG-28 : F1 soumise et validée par le directeur pendant la préparation ; rien d'autre ne s'écrit. */
class GardeCampagneTest {

    GardeCampagne garde(EtapeCampagne etape) {
        CampagneRapportRepository repo = mock(CampagneRapportRepository.class);
        CampagneRapport c = new CampagneRapport();
        c.setAnnee(2026);
        c.setEtape(etape);
        when(repo.findByAnnee(2026)).thenReturn(Optional.of(c));
        return new GardeCampagne(repo);
    }

    static Compte compte(Role r) {
        return Compte.builder().email(r.name() + "@limtic.test").role(r).build();
    }

    @Test
    void f1_par_le_directeur_en_preparation() {
        LigneRapport f1 = new LigneRapport(2026, "F1", 0L, "systeme");
        LigneRapport f3 = new LigneRapport(2026, "F3", 1L, "systeme");
        assertThat(GardeCampagne.identiteParDirecteur(f1, compte(Role.ROLE_DIRECTEUR))).isTrue();
        assertThat(GardeCampagne.identiteParDirecteur(f1, compte(Role.ROLE_ADMIN))).isFalse();
        assertThat(GardeCampagne.identiteParDirecteur(f3, compte(Role.ROLE_DIRECTEUR))).isFalse();

        GardeCampagne g = garde(EtapeCampagne.PREPARATION);
        assertThatCode(() -> g.verifierSoumission(2026, false, true)).doesNotThrowAnyException();
        assertThatCode(() -> g.verifierJugement(2026, true)).doesNotThrowAnyException();
        assertThatThrownBy(() -> g.verifierSoumission(2026, false, false)).isInstanceOf(RegleRapportException.class);
        assertThatThrownBy(() -> g.verifierJugement(2026, false)).isInstanceOf(RegleRapportException.class);
    }

    @Test
    void cloturee_reste_fermee_meme_pour_f1() {
        GardeCampagne g = garde(EtapeCampagne.CLOTUREE);
        assertThatThrownBy(() -> g.verifierSoumission(2026, false, true)).isInstanceOf(RegleRapportException.class);
        assertThatThrownBy(() -> g.verifierJugement(2026, true)).isInstanceOf(RegleRapportException.class);
    }
}
