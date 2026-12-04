package org.projetweb.projetweb.report;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.service.ReportDataService.Donnees;
import org.projetweb.projetweb.service.ReportDataService.Section;
import org.projetweb.projetweb.utils.ReportGenerator;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Les trois formats se génèrent à partir des mêmes données, sans base de données. */
class ReportGeneratorTest {

    private static Donnees exemple() {
        Map<String, String> identite = new LinkedHashMap<>();
        identite.put("Nom du laboratoire", "Laboratoire d’Informatique");
        identite.put("Acronyme", "LIMTIC");
        List<Section> sections = List.of(
                new Section("F2", "Résumé", false, "Historique\nTexte\n\nBilan\nTexte", List.of(), List.of()),
                new Section("F4", "Doctorants", false, null, List.of("Nom", "CIN"),
                        List.of(List.of("Slim Haddad", "91000001"), List.of("Ines Ben Ali", ""))),
                new Section("F8", "Ouvrages", true, null, List.of(), List.of()),
                new Section("F18", "Budget", false, null, List.of("Rubrique", "Alloué (TND)", "Engagé (TND)"),
                        List.of(List.of("Fonctionnement", "40 000,000", "31 500,000"))));
        List<List<String>> recap = List.of(List.of("I-3", "Doctorants", "2", "—"));
        return new Donnees(2026, false, identite, sections, recap);
    }

    private static String debut(byte[] b, int n) {
        return new String(b, 0, Math.min(n, b.length), StandardCharsets.ISO_8859_1);
    }

    @Test
    void docxEstUneArchiveOffice() throws Exception {
        byte[] b = ReportGenerator.docx(exemple());
        assertTrue(b.length > 1000);
        assertEquals("PK", debut(b, 2));
    }

    @Test
    void pdfCommenceParLEnTetePdf() throws Exception {
        byte[] b = ReportGenerator.pdf(exemple());
        assertTrue(b.length > 1000);
        assertEquals("%PDF", debut(b, 4));
    }

    @Test
    void xlsxEstUneArchiveOffice() throws Exception {
        byte[] b = ReportGenerator.xlsx(exemple());
        assertTrue(b.length > 1000);
        assertEquals("PK", debut(b, 2));
    }

    @Test
    void rubriqueNeantEtVideSeGenerent() throws Exception {
        Donnees d = new Donnees(2026, true, Map.of(), List.of(
                new Section("F8", "Ouvrages", true, null, List.of(), List.of())), List.of());
        assertTrue(ReportGenerator.docx(d).length > 0);
        assertTrue(ReportGenerator.pdf(d).length > 0);
        assertTrue(ReportGenerator.xlsx(d).length > 0);
    }
}
