package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.Recapitulatif;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Point 4 : premier jet du bilan, chaque chiffre vérifié contre le récapitulatif. */
class BilanIaServiceTest {

    static RecapitulatifService recap(Map<String, Long> valeurs) {
        RecapitulatifService r = mock(RecapitulatifService.class);
        when(r.recapitulatif(2025)).thenReturn(new Recapitulatif(2025, "serveur", null, valeurs, null, List.of(), null));
        return r;
    }

    @Test
    void seulsLesChiffresDuRecapitulatifSontEnvoyesEtUnChiffreInventeEstSignale() {
        AtomicReference<String> prompt = new AtomicReference<>();
        ModeleIa modele = new ModeleIa(p -> {
            prompt.set(p);
            return "Voici le bilan :\n\"En 2025, le laboratoire a publié 12 articles dans des revues indexées et soutenu 3 thèses, soit 40 % de plus.\"";
        }, 5, "http://x");

        BilanIaService.Bilan b = new BilanIaService(modele, recap(Map.of("publications", 12L, "theses", 3L, "brevets", 0L)))
                .proposer(2025);

        assertThat(prompt.get()).contains("Publications impactées : 12", "Thèses soutenues : 3").doesNotContain("Brevets");
        assertThat(b.texte()).startsWith("En 2025, le laboratoire a publié 12 articles");
        assertThat(b.alertes()).singleElement().asString().contains("« 40 »");
        assertThat(b.chiffres()).extracting(BilanIaService.ChiffreCite::indicateur).containsExactly("publications", "theses");
    }

    @Test
    void unTexteTropLongEstCoupeALaDernierePhrase() {
        String phrase = "Le laboratoire a poursuivi ses travaux en intelligence artificielle. ";
        BilanIaService.Bilan b = BilanIaService.verifier(phrase.repeat(10).trim(), 2025, List.of());
        assertThat(b.texte().length()).isLessThanOrEqualTo(BilanIaService.LIMITE);
        assertThat(b.texte()).endsWith(".");
        assertThat(b.alertes()).anyMatch(a -> a.contains("raccourci"));
    }

    @Test
    void sansChiffreLaDemandeEstRefusee() {
        assertThatThrownBy(() -> new BilanIaService(new ModeleIa(p -> "x", 5, "http://x"), recap(Map.of("publications", 0L))).proposer(2025))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
