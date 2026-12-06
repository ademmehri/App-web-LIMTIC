package org.projetweb.projetweb.service.ia;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Résumé et mots-clés de l'auteur lus dans le texte de l'article, sans IA. */
class ResumeAuteurTest {

    static final String ARTICLE = """
            Deep learning for intrusion detection in industrial
            networks
            Sonia Belkadhi (LIMTIC), Karim Methlouthi (LIMTIC), Paul Durand (Université fictive de Lyon)
            IEEE Access, vol. 12, pp. 10234-10248, 2024
            DOI : 10.1109/ACCESS.2024.1234567
            Résumé
            Cet article propose une méthode d'apprentissage profond pour détecter les intrusions dans les
            réseaux industriels. Les systèmes de contrôle industriels (SCADA) sont de plus en plus connectés et
            donc exposés à des attaques. Nous combinons un réseau de neurones convolutif et un réseau
            récurrent LSTM pour analyser le trafic réseau en temps réel.
            Abstract
            This paper proposes a deep learning method to detect intrusions in industrial networks. Industrial
            control systems (SCADA) are increasingly connected and therefore exposed to attacks.
            Mots-clés : détection d'intrusions ; réseaux industriels ; apprentissage profond ; SCADA ; LSTM
            1. Introduction
            Les réseaux industriels...
            """;

    @Test
    void leResumeEtLesMotsClesDeLAuteurSontReprisTelsQuels() {
        ResumeAuteur.Extrait e = ResumeAuteur.extraire(ARTICLE);
        assertThat(e.resumeFr()).startsWith("Cet article propose une méthode d'apprentissage profond")
                .endsWith("en temps réel.").doesNotContain("Abstract", "\n");
        assertThat(e.resumeEn()).startsWith("This paper proposes").endsWith("exposed to attacks.");
        assertThat(e.resume()).isEqualTo(e.resumeFr());
        assertThat(e.motsCles()).containsExactly("détection d'intrusions", "réseaux industriels", "apprentissage profond", "SCADA", "LSTM");
    }

    @Test
    void formatIeeeSurUneLigneEtIndexTerms() {
        ResumeAuteur.Extrait e = ResumeAuteur.extraire("""
                A survey of federated learning
                Abstract—Federated learning trains a shared model across many devices while keeping the data local,
                which reduces privacy risks and communication costs for large deployments.
                Index Terms—federated learning, privacy, edge computing.
                I. INTRODUCTION
                """);
        assertThat(e.resumeFr()).isNull();
        assertThat(e.resume()).startsWith("Federated learning trains").endsWith("large deployments.");
        assertThat(e.motsCles()).containsExactly("federated learning", "privacy", "edge computing");
    }

    @Test
    void sansIntituleRienNEstInvente() {
        ResumeAuteur.Extrait e = ResumeAuteur.extraire("Note interne - Projet ZEPHYRIN-42\nLe projet est un nom de code fictif.");
        assertThat(e.resume()).isNull();
        assertThat(e.motsCles()).isEmpty();
    }

    @Test
    void unResumeTropLongEstCoupeALaDernierePhrase() {
        String phrase = "Le laboratoire étudie la détection d'intrusions dans les réseaux industriels. ";
        String r = ResumeAuteur.couper(phrase.repeat(40).trim(), ResumeAuteur.MAX_RESUME);
        assertThat(r.length()).isLessThanOrEqualTo(ResumeAuteur.MAX_RESUME);
        assertThat(r).endsWith(".");
    }
}
