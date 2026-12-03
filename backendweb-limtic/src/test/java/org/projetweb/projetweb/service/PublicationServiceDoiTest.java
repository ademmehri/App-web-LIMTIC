package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PublicationServiceDoiTest {

    @Test
    void retireLePrefixeUrlEtMetEnMinuscules() {
        assertThat(PublicationService.normaliserDoi("https://doi.org/10.1109/ABC.2024.123"))
                .isEqualTo("10.1109/abc.2024.123");
        assertThat(PublicationService.normaliserDoi("  DOI:10.1000/XYZ ")).isEqualTo("10.1000/xyz");
        assertThat(PublicationService.normaliserDoi("http://dx.doi.org/10.1/a")).isEqualTo("10.1/a");
    }

    @Test
    void videOuBlancDonneNull() {
        assertThat(PublicationService.normaliserDoi(null)).isNull();
        assertThat(PublicationService.normaliserDoi("   ")).isNull();
        assertThat(PublicationService.normaliserDoi("doi:")).isNull();
    }
}
