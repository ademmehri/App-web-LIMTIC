package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.AuteurPublication;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.enums.Indexation;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CsvFormatterTest {

    @Test
    void cellulesEntreGuillemetsEtGuillemetsDoubles() {
        assertThat(CsvFormatter.cellule("a\"b")).isEqualTo("\"a\"\"b\"");
        assertThat(CsvFormatter.cellule(null)).isEqualTo("\"\"");
        assertThat(CsvFormatter.cellule("x;y")).isEqualTo("\"x;y\"");
    }

    @Test
    void protectionContreLInjectionDeFormules() {
        assertThat(CsvFormatter.cellule("=HYPERLINK(\"http://x\")")).startsWith("\"'=");
        assertThat(CsvFormatter.cellule("+1")).isEqualTo("\"'+1\"");
        assertThat(CsvFormatter.cellule("-2")).isEqualTo("\"'-2\"");
        assertThat(CsvFormatter.cellule("@SUM(A1)")).isEqualTo("\"'@SUM(A1)\"");
    }

    @Test
    void enteteEtLigneDeDonnees() {
        Publication p = Publication.builder().titre("Mon titre").anneePublication(2024).build();
        AuteurPublication a = new AuteurPublication();
        a.setOrdre(1);
        a.setNomExterne("Dupont");
        a.setPrenomExterne("Marie");
        p.getAuteurs().add(a);
        p.setIndexation(Indexation.WOS_JCR);

        String csv = CsvFormatter.formater(List.of(p),
                Map.of(Indexation.WOS_JCR, true, Indexation.SCOPUS, false));
        String[] lignes = csv.split("\r\n");
        assertThat(lignes).hasSize(2);
        assertThat(lignes[0]).startsWith("\"id\";\"type\";\"titre\"");
        assertThat(lignes[1]).contains("\"Mon titre\"").contains("\"Marie Dupont\"")
                .contains("\"2024\"").contains("\"WOS_JCR\"").contains("\"oui\"");
    }
}
