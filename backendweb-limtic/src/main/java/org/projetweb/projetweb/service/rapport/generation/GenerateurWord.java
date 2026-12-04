package org.projetweb.projetweb.service.rapport.generation;

import org.apache.poi.wp.usermodel.HeaderFooterType;
import org.apache.poi.xwpf.model.XWPFHeaderFooterPolicy;
import org.apache.poi.xwpf.usermodel.*;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.*;
import org.projetweb.projetweb.service.rapport.Rubriques.Colonne;
import org.projetweb.projetweb.service.rapport.generation.DonneesDocument.*;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Rapport Word (.docx) avec Apache POI, dans l'ordre du modèle 2025 et de l'aperçu ({@code report-document.ts}) :
 * page de garde, puis les rubriques F2 à F18 sous des titres numérotés automatiquement par Word (liste
 * numérotée commençant à 2, la page de garde étant la rubrique 1), tableaux avec ligne d'en-tête répétée sur
 * chaque page, « Néant » pour une rubrique vide, budget avec reliquat et totaux, tableau récapitulatif (19).
 * Version provisoire : filigrane « PROVISOIRE – NON VALIDÉ » sur chaque page. Pied de page numéroté.
 */
@Component
public class GenerateurWord {

    static final String POLICE = "Calibri";
    static final String BLEU = "1F3864";
    static final String FOND_ENTETE = "D9E2F3";
    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.FRENCH);

    public byte[] generer(DonneesDocument d) {
        try (XWPFDocument doc = new XWPFDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            miseEnPage(doc);
            XWPFHeaderFooterPolicy politique = doc.createHeaderFooterPolicy();
            if (!d.finale()) politique.createWatermark(DonneesDocument.FILIGRANE);
            piedDePage(doc, d);
            BigInteger numerotation = numerotation(doc);

            pageDeGarde(doc, d);
            for (Rubrique r : d.rubriques()) {
                titre(doc, numerotation, r.titre(), r.code().equals("F2"));
                switch (r.code()) {
                    case "F2" -> resume(doc, d.resume());
                    case "F18" -> budget(doc, d.budget());
                    default -> {
                        if (r.vide()) neant(doc);
                        else tableau(doc, r);
                    }
                }
            }
            titre(doc, numerotation, "Tableau récapitulatif", true);
            recapitulatif(doc, d);
            doc.getProperties().getCoreProperties().setTitle(d.titre() + " — " + d.identite().getOrDefault("acronyme", ""));
            doc.getProperties().getCoreProperties().setCreator(d.auteur());
            doc.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // ─── Mise en page ──────────────────────────────────────────────────────

    /** A4 portrait, marges de 2 cm. */
    private static void miseEnPage(XWPFDocument doc) {
        CTSectPr s = doc.getDocument().getBody().isSetSectPr() ? doc.getDocument().getBody().getSectPr()
                : doc.getDocument().getBody().addNewSectPr();
        CTPageSz taille = s.isSetPgSz() ? s.getPgSz() : s.addNewPgSz();
        taille.setW(BigInteger.valueOf(11906));
        taille.setH(BigInteger.valueOf(16838));
        CTPageMar m = s.isSetPgMar() ? s.getPgMar() : s.addNewPgMar();
        BigInteger deuxCm = BigInteger.valueOf(1134);
        m.setTop(deuxCm);
        m.setBottom(deuxCm);
        m.setLeft(deuxCm);
        m.setRight(deuxCm);
    }

    /** « LIMTIC — Rapport d'activité 2026 — version provisoire · page N ». */
    private static void piedDePage(XWPFDocument doc, DonneesDocument d) {
        XWPFFooter pied = doc.createFooter(HeaderFooterType.DEFAULT);
        XWPFParagraph p = pied.createParagraph();
        p.setAlignment(ParagraphAlignment.CENTER);
        texte(p, d.identite().getOrDefault("acronyme", "") + " — " + d.titre() + " — " + d.nature().toLowerCase(Locale.FRENCH)
                + " · page ", 8, false, "595959");
        CTSimpleField champ = p.getCTP().addNewFldSimple();
        champ.setInstr("PAGE");
        CTR r = champ.addNewR();
        CTRPr rpr = r.addNewRPr();
        rpr.addNewSz().setVal(BigInteger.valueOf(16));
        r.addNewT().setStringValue("1");
    }

    /** Liste numérotée « 2. », « 3. »… pour les titres de rubrique (la page de garde est la rubrique 1). */
    private static BigInteger numerotation(XWPFDocument doc) {
        CTAbstractNum abs = CTAbstractNum.Factory.newInstance();
        abs.setAbstractNumId(BigInteger.ONE);
        CTLvl niveau = abs.addNewLvl();
        niveau.setIlvl(BigInteger.ZERO);
        niveau.addNewStart().setVal(BigInteger.TWO);
        niveau.addNewNumFmt().setVal(STNumberFormat.DECIMAL);
        niveau.addNewLvlText().setVal("%1.");
        niveau.addNewLvlJc().setVal(STJc.LEFT);
        XWPFNumbering n = doc.createNumbering();
        BigInteger absId = n.addAbstractNum(new XWPFAbstractNum(abs, n));
        return n.addNum(absId);
    }

    // ─── Blocs ─────────────────────────────────────────────────────────────

    private static void pageDeGarde(XWPFDocument doc, DonneesDocument d) {
        Map<String, String> id = d.identite();
        ligneCentree(doc, "République Tunisienne", 11, false, "404040", 0);
        ligneCentree(doc, "Ministère de l’Enseignement Supérieur et de la Recherche Scientifique", 11, false, "404040", 0);
        ligneCentree(doc, id.getOrDefault("universite", ""), 12, true, "404040", 0);
        ligneCentree(doc, id.getOrDefault("etablissement", ""), 12, false, "404040", 1200);
        ligneCentree(doc, id.getOrDefault("denomination", ""), 18, true, BLEU, 120);
        ligneCentree(doc, "(" + id.getOrDefault("acronyme", "") + ")", 16, true, BLEU, 120);
        ligneCentree(doc, "Code de la structure : " + val(id.get("code")), 11, false, "404040", 1200);
        ligneCentree(doc, d.titre().toUpperCase(Locale.FRENCH), 24, true, BLEU, 120);
        ligneCentree(doc, d.nature(), 13, false, d.finale() ? BLEU : "C00000", 1600);

        ligneCentree(doc, "Chef de la structure : " + val(id.get("chef")), 12, true, "000000", 60);
        ligneCentree(doc, val(id.get("fonction")), 11, false, "404040", 400);
        ligneCentree(doc, "Téléphone : " + val(id.get("telephone")) + "   ·   E-mail : " + val(id.get("email")), 10, false, "404040", 60);
        ligneCentree(doc, "Adresse : " + val(id.get("adresse")), 10, false, "404040", 600);
        ligneCentree(doc, "Document généré le " + JOUR.format(d.genereLe()) + " par " + val(d.auteur())
                + (d.avecCin() ? " — contient les CIN en clair (diffusion restreinte)" : " — CIN masqués"), 8, false, "7F7F7F", 0);
        XWPFParagraph saut = doc.createParagraph();
        saut.createRun().addBreak(BreakType.PAGE);
    }

    private static void titre(XWPFDocument doc, BigInteger numerotation, String titre, boolean nouvellePage) {
        XWPFParagraph p = doc.createParagraph();
        p.setPageBreak(nouvellePage);
        p.setNumID(numerotation);
        p.setNumILvl(BigInteger.ZERO);
        p.setSpacingBefore(240);
        p.setSpacingAfter(120);
        p.setKeepNext(true);
        CTPPr ppr = p.getCTP().isSetPPr() ? p.getCTP().getPPr() : p.getCTP().addNewPPr();
        ppr.addNewOutlineLvl().setVal(BigInteger.ZERO);
        texte(p, titre, 14, true, BLEU);
    }

    private static void resume(XWPFDocument doc, Resume r) {
        if (r == null) {
            neant(doc, "Résumé non validé : il figurera dans le rapport après validation.");
            return;
        }
        for (String[] partie : List.of(new String[]{"Historique", r.historique()},
                new String[]{"Thématiques de recherche", r.thematiques()}, new String[]{"Bilan de l’année", r.bilan()})) {
            XWPFParagraph t = doc.createParagraph();
            t.setSpacingBefore(160);
            t.setKeepNext(true);
            texte(t, partie[0], 12, true, BLEU);
            XWPFParagraph p = doc.createParagraph();
            p.setAlignment(ParagraphAlignment.BOTH);
            texte(p, partie[1], 11, false, "000000");
        }
    }

    private static void neant(XWPFDocument doc) {
        neant(doc, "Néant");
    }

    private static void neant(XWPFDocument doc, String message) {
        XWPFParagraph p = doc.createParagraph();
        p.setSpacingAfter(200);
        XWPFRun r = texte(p, message, 11, false, "404040");
        r.setItalic(true);
    }

    /** Tableau d'une rubrique : colonne N° puis les colonnes du modèle ; en-tête répété sur chaque page. */
    private static void tableau(XWPFDocument doc, Rubrique r) {
        List<Colonne> cols = r.colonnes();
        XWPFTable t = doc.createTable(r.lignes().size() + 1, cols.size() + 1);
        t.setWidth("100%");
        XWPFTableRow entete = t.getRow(0);
        entete.setRepeatHeader(true);
        entete.setCantSplitRow(true);
        cellule(entete.getCell(0), "N°", true, FOND_ENTETE);
        for (int j = 0; j < cols.size(); j++) cellule(entete.getCell(j + 1), cols.get(j).label(), true, FOND_ENTETE);
        for (int i = 0; i < r.lignes().size(); i++) {
            XWPFTableRow row = t.getRow(i + 1);
            row.setCantSplitRow(true);
            cellule(row.getCell(0), String.valueOf(i + 1), false, null);
            Map<String, String> l = r.lignes().get(i);
            for (int j = 0; j < cols.size(); j++) {
                cellule(row.getCell(j + 1), affichage(cols.get(j), l.get(cols.get(j).key())), false, null);
            }
        }
        doc.createParagraph().setSpacingAfter(120);
    }

    private static void budget(XWPFDocument doc, List<LigneBudget> lignes) {
        if (lignes.isEmpty()) {
            neant(doc, "Budget non validé : il figurera dans le rapport après validation.");
            return;
        }
        XWPFTable t = doc.createTable(lignes.size() + 2, 4);
        t.setWidth("100%");
        XWPFTableRow e = t.getRow(0);
        e.setRepeatHeader(true);
        String[] titres = {"Rubrique budgétaire", "Crédits alloués (TND)", "Crédits engagés (TND)", "Reliquat (TND)"};
        for (int j = 0; j < 4; j++) cellule(e.getCell(j), titres[j], true, FOND_ENTETE);
        BigDecimal a = BigDecimal.ZERO, g = BigDecimal.ZERO;
        for (int i = 0; i < lignes.size(); i++) {
            LigneBudget l = lignes.get(i);
            XWPFTableRow row = t.getRow(i + 1);
            cellule(row.getCell(0), l.rubrique(), false, null);
            cellule(row.getCell(1), Formats.montant(l.alloue()), false, null);
            cellule(row.getCell(2), Formats.montant(l.engage()), false, null);
            cellule(row.getCell(3), Formats.montant(l.reliquat()), false, null);
            if (l.alloue() != null) a = a.add(l.alloue());
            if (l.engage() != null) g = g.add(l.engage());
        }
        XWPFTableRow total = t.getRow(lignes.size() + 1);
        cellule(total.getCell(0), "Total", true, "F2F2F2");
        cellule(total.getCell(1), Formats.montant(a), true, "F2F2F2");
        cellule(total.getCell(2), Formats.montant(g), true, "F2F2F2");
        cellule(total.getCell(3), Formats.montant(a.subtract(g)), true, "F2F2F2");
        doc.createParagraph().setSpacingAfter(120);
    }

    private static void recapitulatif(XWPFDocument doc, DonneesDocument d) {
        for (PartieRecap partie : d.recapitulatif()) {
            XWPFParagraph p = doc.createParagraph();
            p.setSpacingBefore(160);
            p.setKeepNext(true);
            texte(p, partie.libelle(), 12, true, BLEU);
            XWPFTable t = doc.createTable(partie.lignes().size() + 1, 4);
            t.setWidth("100%");
            XWPFTableRow e = t.getRow(0);
            e.setRepeatHeader(true);
            String[] titres = {"Code", "Intitulé", String.valueOf(d.annee()), String.valueOf(d.annee() - 1)};
            for (int j = 0; j < 4; j++) cellule(e.getCell(j), titres[j], true, FOND_ENTETE);
            for (int i = 0; i < partie.lignes().size(); i++) {
                LigneRecap l = partie.lignes().get(i);
                XWPFTableRow row = t.getRow(i + 1);
                cellule(row.getCell(0), l.code(), false, null);
                cellule(row.getCell(1), l.intitule(), false, null);
                cellule(row.getCell(2), l.valeur() == null ? "—" : l.valeur().toString(), false, null);
                cellule(row.getCell(3), l.precedent() == null ? "—" : l.precedent().toString(), false, null);
            }
        }
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    static String affichage(Colonne c, String v) {
        if (v == null || v.isBlank()) return "—";
        if ("date".equals(c.kind())) return Formats.date(v);
        return v;
    }

    private static void ligneCentree(XWPFDocument doc, String s, int taille, boolean gras, String couleur, int apres) {
        XWPFParagraph p = doc.createParagraph();
        p.setAlignment(ParagraphAlignment.CENTER);
        p.setSpacingAfter(apres);
        texte(p, s, taille, gras, couleur);
    }

    private static void cellule(XWPFTableCell c, String s, boolean gras, String fond) {
        if (fond != null) c.setColor(fond);
        c.setVerticalAlignment(XWPFTableCell.XWPFVertAlign.CENTER);
        XWPFParagraph p = c.getParagraphs().isEmpty() ? c.addParagraph() : c.getParagraphs().get(0);
        p.setSpacingAfter(0);
        texte(p, s, 9, gras, "000000");
    }

    private static XWPFRun texte(XWPFParagraph p, String s, int taille, boolean gras, String couleur) {
        XWPFRun r = p.createRun();
        r.setFontFamily(POLICE);
        r.setFontSize(taille);
        r.setBold(gras);
        r.setColor(couleur);
        String[] lignes = (s == null ? "" : s).split("\\R", -1);
        for (int i = 0; i < lignes.length; i++) {
            if (i > 0) r.addBreak();
            r.setText(lignes[i], i);
        }
        return r;
    }

    private static String val(String s) {
        return s == null || s.isBlank() ? "—" : s;
    }
}
