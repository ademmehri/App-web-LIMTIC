package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.repository.DomaineRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Point 5 : référence collée, axes suggérés. */
class PublicationsIaServiceTest {

    @Test
    void uneReferenceEstDecomposeeEtLesValeursDouteusesSontEcartees() {
        ModeleIa modele = new ModeleIa(p -> """
                Voici : {"type": "revue", "titre": "  Deep   learning for Arabic NLP ",
                 "auteurs": [{"prenom": "Karim", "nom": "Methlouthi1"}, "Durand"],
                 "annee": "2023", "revue": "IEEE Access", "doi": "https://doi.org/10.1109/ACCESS.2023.12345",
                 "isbn": null}""", 5, "http://x");
        PublicationsIaService.Reference r = new PublicationsIaService(modele, mock(DomaineRepository.class), null)
                .decomposer("K. Methlouthi, P. Durand. Deep learning for Arabic NLP. IEEE Access, 2023.");

        assertThat(r.type()).isEqualTo("REVUE");
        assertThat(r.titre()).isEqualTo("Deep learning for Arabic NLP");
        assertThat(r.auteurs()).containsExactly(new PublicationsIaService.AuteurPropose("Karim", "Methlouthi"),
                new PublicationsIaService.AuteurPropose("", "Durand"));
        assertThat(r.annee()).isEqualTo(2023);
        assertThat(r.doi()).isEqualTo("10.1109/ACCESS.2023.12345");
        assertThat(r.isbn()).isNull();
    }

    @Test
    void unTypeInconnuEtUnDoiInvalideSontIgnores() {
        ModeleIa modele = new ModeleIa(p -> "{\"type\": \"THESE\", \"titre\": \"T\", \"annee\": 1700, \"doi\": \"pas un doi\"}", 5, "http://x");
        PublicationsIaService.Reference r = new PublicationsIaService(modele, mock(DomaineRepository.class), null).decomposer("T");
        assertThat(r.type()).isNull();
        assertThat(r.annee()).isNull();
        assertThat(r.doi()).isNull();
    }

    @Test
    void uneReferenceVideOuTropLongueEstRefusee() {
        PublicationsIaService s = new PublicationsIaService(new ModeleIa(p -> "{}", 5, "http://x"), mock(DomaineRepository.class), null);
        assertThatThrownBy(() -> s.decomposer(" ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> s.decomposer("x".repeat(PublicationsIaService.MAX_REFERENCE + 1))).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void seulsLesAxesExistantsSontProposesEtDeuxAuPlus() {
        DomaineRepository repo = mock(DomaineRepository.class);
        when(repo.findAll()).thenReturn(List.of(
                Domaine.builder().id(1L).nom("Intelligence artificielle").build(),
                Domaine.builder().id(2L).nom("Réseaux").descriptionPourClassement("réseaux, sécurité").build(),
                Domaine.builder().id(3L).nom("Imagerie").build()));
        ModeleIa modele = new ModeleIa(p -> "{\"axes\": [99, 2, 2, 1, 3]}", 5, "http://x");

        List<PublicationsIaService.AxePropose> axes = new PublicationsIaService(modele, repo, null).axes("Détection d'intrusions", null);

        assertThat(axes).extracting(PublicationsIaService.AxePropose::id).containsExactly(2L, 1L);
    }

    @Test
    void sansTitreNiResumeLesAxesSontRefuses() {
        PublicationsIaService s = new PublicationsIaService(new ModeleIa(p -> "{}", 5, "http://x"), mock(DomaineRepository.class), null);
        assertThatThrownBy(() -> s.axes(" ", null)).isInstanceOf(IllegalArgumentException.class);
    }
}
