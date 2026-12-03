package org.projetweb.projetweb.utils;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.xwpf.usermodel.ParagraphAlignment;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.projetweb.projetweb.service.ReportDataService.Donnees;
import org.projetweb.projetweb.service.ReportDataService.Section;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;

/** Écrit les données du rapport en Word, PDF ou Excel. */
public final class ReportGenerator {

    private static final String AUCUNE = "Aucune donnée validée pour cette rubrique.";

    private ReportGenerator() {}

    private static String titreDocument(Donnees d) {
        return "Rapport d’activité " + d.annee() + (d.finale() ? "" : " — version provisoire");
    }

    private static String nomLabo(Donnees d) {
        String n = d.identite().get("Nom du laboratoire");
        String a = d.identite().get("Acronyme");
        return (n == null || n.isBlank()) ? "LIMTIC" : (a == null || a.isBlank() ? n : n + " (" + a + ")");
    }

    private static String message(Section s) {
        return s.neant() ? "Néant cette année." : AUCUNE;
    }

    // ═══ Word ══════════════════════════════════════════════════════════════

    public static byte[] docx(Donnees d) throws IOException {
        try (XWPFDocument doc = new XWPFDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            XWPFParagraph t = doc.createParagraph();
            t.setAlignment(ParagraphAlignment.CENTER);
            XWPFRun r = t.createRun();
            r.setBold(true);
            r.setFontSize(22);
            r.setText(titreDocument(d));
            XWPFParagraph s = doc.createParagraph();
            s.setAlignment(ParagraphAlignment.CENTER);
            XWPFRun rs = s.createRun();
            rs.setFontSize(13);
            rs.setText(nomLabo(d));

            titre(doc, "F1. Identité de la structure");
            tableau(doc, List.of("Rubrique", "Valeur"),
                    d.identite().entrySet().stream().map(e -> List.of(e.getKey(), e.getValue())).toList());

            titre(doc, "Récapitulatif chiffré");
            tableau(doc, List.of("Ligne", "Intitulé", String.valueOf(d.annee()), String.valueOf(d.annee() - 1)),
                    d.recapitulatif());

            for (Section sec : d.sections()) {
                titre(doc, sec.code() + ". " + sec.titre());
                if (sec.texte() != null) {
                    for (String bloc : sec.texte().split("\n")) {
                        XWPFParagraph p = doc.createParagraph();
                        XWPFRun pr = p.createRun();
                        pr.setFontSize(10);
                        pr.setText(bloc);
                    }
                } else if (sec.colonnes().isEmpty() || sec.lignes().isEmpty()) {
                    XWPFParagraph p = doc.createParagraph();
                    XWPFRun pr = p.createRun();
                    pr.setItalic(true);
                    pr.setText(message(sec));
                } else {
                    tableau(doc, sec.colonnes(), sec.lignes());
                }
            }
            doc.write(out);
            return out.toByteArray();
        }
    }

    private static void titre(XWPFDocument doc, String texte) {
        XWPFParagraph p = doc.createParagraph();
        p.setSpacingBefore(240);
        XWPFRun r = p.createRun();
        r.setBold(true);
        r.setFontSize(14);
        r.setText(texte);
    }

    private static void tableau(XWPFDocument doc, List<String> colonnes, List<List<String>> lignes) {
        XWPFTable t = doc.createTable(lignes.size() + 1, colonnes.size());
        XWPFTableRow head = t.getRow(0);
        for (int j = 0; j < colonnes.size(); j++) cellule(head.getCell(j), colonnes.get(j), true);
        for (int i = 0; i < lignes.size(); i++) {
            XWPFTableRow row = t.getRow(i + 1);
            List<String> l = lignes.get(i);
            for (int j = 0; j < colonnes.size(); j++) cellule(row.getCell(j), j < l.size() ? l.get(j) : "", false);
        }
    }

    private static void cellule(XWPFTableCell c, String texte, boolean gras) {
        XWPFParagraph p = c.getParagraphs().get(0);
        XWPFRun r = p.createRun();
        r.setFontSize(9);
        r.setBold(gras);
        r.setText(texte == null ? "" : texte);
    }

    // ═══ PDF ═══════════════════════════════════════════════════════════════

    public static byte[] pdf(Donnees d) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4.rotate(), 36, 36, 36, 36);
        PdfWriter.getInstance(doc, out);
        doc.open();
        Font h1 = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 20);
        Font h2 = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13);
        Font txt = FontFactory.getFont(FontFactory.HELVETICA, 10);
        Font ital = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 10);

        Paragraph titre = new Paragraph(titreDocument(d), h1);
        titre.setAlignment(Element.ALIGN_CENTER);
        doc.add(titre);
        Paragraph labo = new Paragraph(nomLabo(d), txt);
        labo.setAlignment(Element.ALIGN_CENTER);
        labo.setSpacingAfter(12);
        doc.add(labo);

        doc.add(new Paragraph("F1. Identité de la structure", h2));
        pdfTable(doc, List.of("Rubrique", "Valeur"),
                d.identite().entrySet().stream().map(e -> List.of(e.getKey(), e.getValue())).toList());
        doc.add(new Paragraph("Récapitulatif chiffré", h2));
        pdfTable(doc, List.of("Ligne", "Intitulé", String.valueOf(d.annee()), String.valueOf(d.annee() - 1)),
                d.recapitulatif());

        for (Section sec : d.sections()) {
            Paragraph p = new Paragraph(sec.code() + ". " + sec.titre(), h2);
            p.setSpacingBefore(10);
            doc.add(p);
            if (sec.texte() != null) {
                doc.add(new Paragraph(sec.texte(), txt));
            } else if (sec.colonnes().isEmpty() || sec.lignes().isEmpty()) {
                doc.add(new Paragraph(message(sec), ital));
            } else {
                pdfTable(doc, sec.colonnes(), sec.lignes());
            }
        }
        doc.close();
        return out.toByteArray();
    }

    private static void pdfTable(Document doc, List<String> colonnes, List<List<String>> lignes) throws Exception {
        Font fh = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.WHITE);
        Font fc = FontFactory.getFont(FontFactory.HELVETICA, 9);
        PdfPTable t = new PdfPTable(colonnes.size());
        t.setWidthPercentage(100);
        t.setSpacingBefore(4);
        t.setSpacingAfter(6);
        for (String c : colonnes) {
            PdfPCell cell = new PdfPCell(new Phrase(c, fh));
            cell.setBackgroundColor(new Color(31, 78, 121));
            cell.setPadding(4);
            t.addCell(cell);
        }
        t.setHeaderRows(1);
        for (List<String> l : lignes) {
            for (int j = 0; j < colonnes.size(); j++) {
                PdfPCell cell = new PdfPCell(new Phrase(j < l.size() && l.get(j) != null ? l.get(j) : "", fc));
                cell.setPadding(3);
                t.addCell(cell);
            }
        }
        doc.add(t);
    }

    // ═══ Excel ═════════════════════════════════════════════════════════════

    public static byte[] xlsx(Donnees d) throws IOException {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle gras = wb.createCellStyle();
            org.apache.poi.ss.usermodel.Font f = wb.createFont();
            f.setBold(true);
            gras.setFont(f);

            feuille(wb, gras, "Récapitulatif", List.of("Ligne", "Intitulé", String.valueOf(d.annee()), String.valueOf(d.annee() - 1)),
                    d.recapitulatif());
            feuille(wb, gras, "F1 Identité", List.of("Rubrique", "Valeur"),
                    d.identite().entrySet().stream().map((Map.Entry<String, String> e) -> List.of(e.getKey(), e.getValue())).toList());
            for (Section sec : d.sections()) {
                List<String> cols = sec.colonnes();
                List<List<String>> lignes = sec.lignes();
                if (sec.texte() != null) {
                    cols = List.of("Texte");
                    lignes = java.util.Arrays.stream(sec.texte().split("\n")).map(x -> List.of(x)).toList();
                } else if (cols.isEmpty()) {
                    cols = List.of("Information");
                    lignes = List.of(List.of(message(sec)));
                }
                String nom = (sec.code() + " " + sec.titre()).replaceAll("[\\\\/?*\\[\\]:]", " ");
                feuille(wb, gras, nom.length() > 31 ? nom.substring(0, 31) : nom, cols, lignes);
            }
            wb.write(out);
            return out.toByteArray();
        }
    }

    private static void feuille(XSSFWorkbook wb, CellStyle gras, String nom, List<String> colonnes, List<List<String>> lignes) {
        Sheet sh = wb.createSheet(nom);
        Row head = sh.createRow(0);
        for (int j = 0; j < colonnes.size(); j++) {
            Cell c = head.createCell(j);
            c.setCellValue(colonnes.get(j));
            c.setCellStyle(gras);
        }
        for (int i = 0; i < lignes.size(); i++) {
            Row row = sh.createRow(i + 1);
            List<String> l = lignes.get(i);
            for (int j = 0; j < colonnes.size(); j++) row.createCell(j).setCellValue(j < l.size() && l.get(j) != null ? l.get(j) : "");
        }
        for (int j = 0; j < colonnes.size(); j++) {
            sh.autoSizeColumn(j);
            if (sh.getColumnWidth(j) > 60 * 256) sh.setColumnWidth(j, 60 * 256);
        }
    }
}
