package org.projetweb.projetweb.service.rapport.generation;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.WorkbookUtil;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.projetweb.projetweb.service.rapport.Rubriques;
import org.projetweb.projetweb.service.rapport.Rubriques.Colonne;
import org.projetweb.projetweb.service.rapport.generation.DonneesDocument.*;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.util.*;

/**
 * Classeur Excel (POI) : un onglet « Identité », un par rubrique (F2 à F18, « Néant » le cas échéant) et un
 * onglet « Récapitulatif ». En-têtes en gras et figés ; nombres et montants en cellules numériques. Version
 * provisoire : mention « PROVISOIRE – NON VALIDÉ » en tête de chaque onglet.
 */
@Component
public class GenerateurExcel {

    public byte[] generer(DonneesDocument d) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Styles st = new Styles(wb);

            Sheet id = wb.createSheet("Identité");
            int r = bandeau(id, d, st, 2);
            for (Map.Entry<String, String> e : d.identite().entrySet()) {
                if (e.getKey().equals("logo")) continue;
                Row row = id.createRow(r++);
                texte(row, 0, libelleIdentite(e.getKey()), st.gras);
                texte(row, 1, e.getValue(), st.normal);
            }
            id.setColumnWidth(0, 32 * 256);
            id.setColumnWidth(1, 80 * 256);

            for (Rubrique rub : d.rubriques()) {
                Sheet s = wb.createSheet(nomFeuille(rub));
                switch (rub.code()) {
                    case "F2" -> resume(s, d, st);
                    case "F18" -> budget(s, d, st);
                    default -> tableau(s, d, rub, st);
                }
            }

            Sheet recap = wb.createSheet("Récapitulatif");
            int i = bandeau(recap, d, st, 4);
            Row e = recap.createRow(i++);
            String[] titres = {"Code", "Intitulé", String.valueOf(d.annee()), String.valueOf(d.annee() - 1)};
            for (int j = 0; j < titres.length; j++) texte(e, j, titres[j], st.entete);
            recap.createFreezePane(0, i);
            for (PartieRecap p : d.recapitulatif()) {
                texte(recap.createRow(i++), 0, p.libelle(), st.gras);
                for (LigneRecap l : p.lignes()) {
                    Row row = recap.createRow(i++);
                    texte(row, 0, l.code(), st.normal);
                    texte(row, 1, l.intitule(), st.normal);
                    nombre(row, 2, l.valeur(), st);
                    nombre(row, 3, l.precedent(), st);
                }
            }
            recap.setColumnWidth(0, 8 * 256);
            recap.setColumnWidth(1, 42 * 256);
            recap.setColumnWidth(2, 10 * 256);
            recap.setColumnWidth(3, 10 * 256);

            wb.getProperties().getCoreProperties().setTitle(d.titre());
            wb.getProperties().getCoreProperties().setCreator(d.auteur());
            wb.write(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static void tableau(Sheet s, DonneesDocument d, Rubrique rub, Styles st) {
        List<Colonne> cols = rub.colonnes();
        int i = bandeau(s, d, st, cols.size() + 1);
        if (rub.vide()) {
            texte(s.createRow(i), 0, "Néant", st.italique);
            s.setColumnWidth(0, 20 * 256);
            return;
        }
        Row e = s.createRow(i++);
        texte(e, 0, "N°", st.entete);
        for (int j = 0; j < cols.size(); j++) texte(e, j + 1, cols.get(j).label(), st.entete);
        s.createFreezePane(0, i);
        int[] largeurs = new int[cols.size() + 1];
        largeurs[0] = 5;
        for (int j = 0; j < cols.size(); j++) largeurs[j + 1] = cols.get(j).label().length() + 2;
        int n = 1;
        for (Map<String, String> l : rub.lignes()) {
            Row row = s.createRow(i++);
            row.createCell(0).setCellValue(n++);
            for (int j = 0; j < cols.size(); j++) {
                String v = GenerateurWord.affichage(cols.get(j), l.get(cols.get(j).key()));
                if ("year".equals(cols.get(j).kind()) && v.matches("\\d{4}")) row.createCell(j + 1).setCellValue(Integer.parseInt(v));
                else texte(row, j + 1, v, st.normal);
                largeurs[j + 1] = Math.max(largeurs[j + 1], Math.min(60, v.length() + 2));
            }
        }
        for (int j = 0; j < largeurs.length; j++) s.setColumnWidth(j, largeurs[j] * 256);
    }

    private static void resume(Sheet s, DonneesDocument d, Styles st) {
        int i = bandeau(s, d, st, 2);
        if (d.resume() == null) {
            texte(s.createRow(i), 0, "Résumé non validé", st.italique);
            return;
        }
        String[][] parties = {{"Historique", d.resume().historique()}, {"Thématiques de recherche", d.resume().thematiques()},
                {"Bilan de l’année", d.resume().bilan()}};
        for (String[] p : parties) {
            Row row = s.createRow(i++);
            texte(row, 0, p[0], st.gras);
            texte(row, 1, p[1], st.retour);
        }
        s.setColumnWidth(0, 26 * 256);
        s.setColumnWidth(1, 100 * 256);
    }

    private static void budget(Sheet s, DonneesDocument d, Styles st) {
        int i = bandeau(s, d, st, 4);
        if (d.budget().isEmpty()) {
            texte(s.createRow(i), 0, "Budget non validé", st.italique);
            return;
        }
        Row e = s.createRow(i++);
        String[] titres = {"Rubrique budgétaire", "Crédits alloués (TND)", "Crédits engagés (TND)", "Reliquat (TND)"};
        for (int j = 0; j < 4; j++) texte(e, j, titres[j], st.entete);
        int premiere = i + 1;
        for (LigneBudget l : d.budget()) {
            Row row = s.createRow(i++);
            texte(row, 0, l.rubrique(), st.normal);
            montant(row, 1, l.alloue(), st.montant);
            montant(row, 2, l.engage(), st.montant);
            row.createCell(3).setCellFormula("B" + (row.getRowNum() + 1) + "-C" + (row.getRowNum() + 1));
            row.getCell(3).setCellStyle(st.montant);
        }
        Row total = s.createRow(i);
        texte(total, 0, "Total", st.gras);
        for (int j = 1; j <= 3; j++) {
            String col = String.valueOf((char) ('A' + j));
            total.createCell(j).setCellFormula("SUM(" + col + premiere + ":" + col + i + ")");
            total.getCell(j).setCellStyle(st.montantGras);
        }
        for (int j = 0; j < 4; j++) s.setColumnWidth(j, (j == 0 ? 32 : 22) * 256);
    }

    /** Titre de l'onglet (et mention provisoire) ; renvoie la première ligne libre. */
    private static int bandeau(Sheet s, DonneesDocument d, Styles st, int colonnes) {
        texte(s.createRow(0), 0, d.identite().getOrDefault("acronyme", "") + " — " + d.titre() + " — " + d.nature(), st.titre);
        if (!d.finale()) {
            texte(s.createRow(1), 0, DonneesDocument.FILIGRANE, st.provisoire);
            return 3;
        }
        return 2;
    }

    static String nomFeuille(Rubrique r) {
        String court = Rubriques.exiger(r.code()).titreCourt();
        String nom = r.code() + " " + court;
        return WorkbookUtil.createSafeSheetName(nom.length() > 31 ? nom.substring(0, 31) : nom);
    }

    private static String libelleIdentite(String cle) {
        return switch (cle) {
            case "denomination" -> "Dénomination";
            case "code" -> "Code de la structure";
            case "etablissement" -> "Établissement de rattachement";
            case "universite" -> "Université";
            case "chef" -> "Chef de la structure";
            case "fonction" -> "Fonction";
            case "telephone" -> "Téléphone";
            case "email" -> "E-mail";
            case "adresse" -> "Adresse";
            case "acronyme" -> "Acronyme";
            default -> cle;
        };
    }

    private static void texte(Row row, int j, String v, CellStyle style) {
        Cell c = row.createCell(j);
        c.setCellValue(v == null ? "" : v);
        c.setCellStyle(style);
    }

    private static void nombre(Row row, int j, Long v, Styles st) {
        if (v == null) texte(row, j, "—", st.normal);
        else row.createCell(j).setCellValue(v);
    }

    private static void montant(Row row, int j, BigDecimal v, CellStyle style) {
        Cell c = row.createCell(j);
        if (v != null) c.setCellValue(v.doubleValue());
        c.setCellStyle(style);
    }

    private static final class Styles {
        final CellStyle normal, gras, entete, titre, provisoire, italique, retour, montant, montantGras;

        Styles(Workbook wb) {
            normal = wb.createCellStyle();
            normal.setVerticalAlignment(VerticalAlignment.TOP);
            gras = style(wb, true, false, (short) 11, IndexedColors.BLACK);
            italique = style(wb, false, true, (short) 11, IndexedColors.GREY_50_PERCENT);
            titre = style(wb, true, false, (short) 13, IndexedColors.DARK_BLUE);
            provisoire = style(wb, true, false, (short) 11, IndexedColors.RED);
            entete = style(wb, true, false, (short) 11, IndexedColors.BLACK);
            entete.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
            entete.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            entete.setBorderBottom(BorderStyle.THIN);
            entete.setWrapText(true);
            retour = wb.createCellStyle();
            retour.setWrapText(true);
            retour.setVerticalAlignment(VerticalAlignment.TOP);
            short format = wb.createDataFormat().getFormat("# ##0.000");
            montant = wb.createCellStyle();
            montant.setDataFormat(format);
            montantGras = style(wb, true, false, (short) 11, IndexedColors.BLACK);
            montantGras.setDataFormat(format);
        }

        private static CellStyle style(Workbook wb, boolean gras, boolean italique, short taille, IndexedColors couleur) {
            Font f = wb.createFont();
            f.setBold(gras);
            f.setItalic(italique);
            f.setFontHeightInPoints(taille);
            f.setColor(couleur.getIndex());
            CellStyle s = wb.createCellStyle();
            s.setFont(f);
            return s;
        }
    }
}
