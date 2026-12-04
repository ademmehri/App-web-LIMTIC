package org.projetweb.projetweb.service.rapport.recapitulatif;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;

/** Export du récapitulatif : CSV pour Excel français et classeur XLSX lisible. */
class ExportRecapitulatifTest {

    final List<List<String>> table = List.of(
            List.of("Code", "Intitulé", "Valeur 2026", "Règle de calcul"),
            List.of("I-1", "Corps A", "9", "Enseignants-chercheurs actifs ; grade PR, MC ou MT."),
            List.of("II-3", "=HYPERLINK(\"x\")", "—", "Chapitres d’ouvrage"));

    @Test
    void csv_bom_point_virgule_guillemets_et_formules_neutralisees() {
        String csv = new String(RecapitulatifService.csv(table), StandardCharsets.UTF_8);
        assertThat(csv).startsWith("﻿Code;Intitulé;Valeur 2026;Règle de calcul\r\n");
        assertThat(csv).contains("I-1;Corps A;9;\"Enseignants-chercheurs actifs ; grade PR, MC ou MT.\"\r\n");
        assertThat(csv).contains("\"'=HYPERLINK(\"\"x\"\")\"");
    }

    @Test
    void xlsx_classeur_avec_une_feuille_et_des_nombres() throws Exception {
        byte[] xlsx = ClasseurXlsx.ecrire("Récapitulatif 2026", table);
        Map<String, String> parties = new HashMap<>();
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(xlsx))) {
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) parties.put(e.getName(), new String(z.readAllBytes(), StandardCharsets.UTF_8));
        }
        assertThat(parties).containsKeys("[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/styles.xml",
                "xl/worksheets/sheet1.xml");
        String feuille = parties.get("xl/worksheets/sheet1.xml");
        assertThat(feuille).contains("<c r=\"C2\"><v>9</v></c>");
        assertThat(feuille).contains("=HYPERLINK(&quot;x&quot;)");
        assertThat(parties.get("xl/workbook.xml")).contains("name=\"Récapitulatif 2026\"");
    }
}
