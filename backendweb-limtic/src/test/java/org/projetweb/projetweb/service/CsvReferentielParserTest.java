package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.QuartileJournal;
import org.projetweb.projetweb.service.CsvReferentielParser.Ligne;

import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CsvReferentielParserTest {

    @Test
    void exportScimagePointVirguleAvecBomEtGuillemets() {
        String csv = "\uFEFFRank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;Publisher\r\n"
                + "1;123;\"IEEE Transactions on Pattern Analysis; and Machine Intelligence\";journal;\"01628828, 19393539\";\"5,3\";Q1;IEEE\r\n"
                + "2;456;Revue Locale;journal;-;;-;\r\n";
        List<Ligne> lignes = CsvReferentielParser.lire(csv);

        assertThat(lignes).hasSize(2);
        assertThat(lignes.get(0).numero()).isEqualTo(2);
        assertThat(CsvReferentielParser.valeur(lignes.get(0).valeurs(), "title"))
                .isEqualTo("IEEE Transactions on Pattern Analysis; and Machine Intelligence");
        assertThat(CsvReferentielParser.valeur(lignes.get(0).valeurs(), "sjr best quartile")).isEqualTo("Q1");
        assertThat(CsvReferentielParser.valeur(lignes.get(0).valeurs(), "publisher")).isEqualTo("IEEE");
        assertThat(CsvReferentielParser.valeur(lignes.get(1).valeurs(), "sjr")).isNull();
    }

    @Test
    void separateurVirguleGuillemetsDoublesEtRetourALaLigneDansUnChamp() {
        String csv = "Title,Acronym,Rank\n"
                + "\"Conf on \"\"Vision\"\", Graphics\",CVG,A*\n"
                + "\"Titre sur\ndeux lignes\",TDL,B\n"
                + "\n";
        List<Ligne> lignes = CsvReferentielParser.lire(csv);

        assertThat(lignes).hasSize(2);
        assertThat(lignes.get(0).valeurs().get("title")).isEqualTo("Conf on \"Vision\", Graphics");
        assertThat(lignes.get(0).valeurs().get("rank")).isEqualTo("A*");
        assertThat(lignes.get(1).valeurs().get("title")).isEqualTo("Titre sur\ndeux lignes");
    }

    @Test
    void enTetesNormalisesEtFichierVide() {
        assertThat(CsvReferentielParser.normaliserEntete("  Éditeur / Publisher ")).isEqualTo("editeur publisher");
        assertThat(CsvReferentielParser.lire("")).isEmpty();
        assertThat(CsvReferentielParser.lire("Title;Issn\n")).isEmpty();
    }

    @Test
    void issnQuartileEtRangCore() {
        assertThat(ReferentielImportService.premierIssn("01628828, 19393539")).isEqualTo("0162-8828");
        assertThat(ReferentielImportService.premierIssn("1939-353x")).isEqualTo("1939-353X");
        assertThat(ReferentielImportService.premierIssn("-")).isNull();
        assertThat(ReferentielImportService.premierIssn("123")).isNull();

        assertThat(ReferentielImportService.quartile("q2")).isEqualTo(QuartileJournal.Q2);
        assertThat(ReferentielImportService.quartile("3")).isEqualTo(QuartileJournal.Q3);
        assertThat(ReferentielImportService.quartile("-")).isNull();

        assertThat(ReferentielImportService.classeCore("A*")).isEqualTo(ClasseCore.A_STAR);
        assertThat(ReferentielImportService.classeCore(" b ")).isEqualTo(ClasseCore.B);
        assertThat(ReferentielImportService.classeCore("Unranked")).isNull();
    }

    @Test
    void decodageUtf8PuisRepliWindows1252() {
        assertThat(ReferentielImportService.decoder("Éditeur".getBytes(StandardCharsets.UTF_8))).isEqualTo("Éditeur");
        assertThat(ReferentielImportService.decoder("Éditeur".getBytes(Charset.forName("windows-1252"))))
                .isEqualTo("Éditeur");
    }
}
