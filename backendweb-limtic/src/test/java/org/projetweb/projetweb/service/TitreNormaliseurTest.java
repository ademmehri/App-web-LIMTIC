package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class TitreNormaliseurTest {

    @Test
    void sansAccentsNiPonctuationNiCasse() {
        assertThat(TitreNormaliseur.normaliser("Étude d'un Réseau-Neuronal !"))
                .isEqualTo("etude d un reseau neuronal");
    }

    @Test
    void deuxTitresEquivalentsDonnentLaMemeCle() {
        assertThat(TitreNormaliseur.normaliser("Deep  Learning: a survey"))
                .isEqualTo(TitreNormaliseur.normaliser("deep learning - A Survey."));
    }

    @Test
    void videDonneNull() {
        assertThat(TitreNormaliseur.normaliser(null)).isNull();
        assertThat(TitreNormaliseur.normaliser(" ... ")).isNull();
    }
}
