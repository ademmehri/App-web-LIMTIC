package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Aides à la rédaction : traduction (point 2). */
class RedactionIaServiceTest {

    static ModeleIa repond(String reponse) {
        return new ModeleIa(prompt -> reponse, 5, "http://x");
    }

    @Test
    void laTraductionEstDebarrasseeDesPhrasesDIntroduction() {
        RedactionIaService s = new RedactionIaService(repond("Voici la traduction :\n\"We propose a deep learning method for intrusion detection.\""));
        assertThat(s.traduire("Nous proposons une méthode d'apprentissage profond pour la détection d'intrusions.", "en"))
                .isEqualTo("We propose a deep learning method for intrusion detection.");
    }

    @Test
    void lesDemandesInvalidesSontRefusees() {
        RedactionIaService s = new RedactionIaService(repond("x"));
        assertThatThrownBy(() -> s.traduire(" ", "EN")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> s.traduire("Texte", "DE")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> s.traduire("a".repeat(RedactionIaService.MAX_TRADUCTION + 1), "EN"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
