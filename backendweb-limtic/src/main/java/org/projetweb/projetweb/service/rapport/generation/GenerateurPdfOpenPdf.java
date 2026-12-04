package org.projetweb.projetweb.service.rapport.generation;

import com.lowagie.text.*;
import com.lowagie.text.pdf.*;
import org.projetweb.projetweb.service.rapport.Rubriques.Colonne;
import org.projetweb.projetweb.service.rapport.generation.DonneesDocument.*;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * PDF de repli (OpenPDF) quand LibreOffice n'est pas installé : même contenu et même ordre que le Word, titres
 * numérotés 2 à 19, tableaux avec en-tête répété, « Néant », filigrane « PROVISOIRE – NON VALIDÉ » en
 * diagonale sur chaque page d'une version provisoire, numéro de page en pied.
 */
@Component
public class GenerateurPdfOpenPdf {

    private static final Color BLEU = new Color(0x1F, 0x38, 0x64);
    private static final Color FOND = new Color(0xD9, 0xE2, 0xF3);
    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.FRENCH);

    /** Écrivain du document en cours (position verticale pour éviter un titre seul en bas de page). */
    private PdfWriter ecrivain;

    public synchronized byte[] generer(DonneesDocument d) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 57, 57, 57, 57);
        try {
            PdfWriter w = PdfWriter.getInstance(doc, out);
            BaseFont base = BaseFont.createFont(BaseFont.HELVETICA, BaseFont.CP1252, BaseFont.NOT_EMBEDDED);
            BaseFont gras = BaseFont.createFont(BaseFont.HELVETICA_BOLD, BaseFont.CP1252, BaseFont.NOT_EMBEDDED);
            w.setPageEvent(new Decor(d, base, gras));
            doc.addTitle(t(d.titre()));
            doc.addCreator(t(d.auteur()));
            doc.open();
            Polices f = new Polices(base, gras);
            this.ecrivain = w;

            pageDeGarde(doc, d, f);
            for (Rubrique r : d.rubriques()) {
                if (r.code().equals("F2")) doc.newPage();
                titre(doc, r.numero() + ". " + r.titre(), f);
                switch (r.code()) {
                    case "F2" -> resume(doc, d.resume(), f);
                    case "F18" -> budget(doc, d.budget(), f);
                    default -> {
                        if (r.vide()) doc.add(new Paragraph(t("Néant"), f.italique));
                        else tableau(doc, r, f);
                    }
                }
            }
            doc.newPage();
            titre(doc, d.numeroRecapitulatif() + ". Tableau récapitulatif", f);
            for (PartieRecap p : d.recapitulatif()) {
                Paragraph sous = new Paragraph(t(p.libelle()), f.sousTitre);
                sous.setSpacingBefore(8);
                sous.setSpacingAfter(4);
                doc.add(sous);
                PdfPTable tab = table(new float[]{1.2f, 6f, 1.4f, 1.4f});
                entetes(tab, f, "Code", "Intitulé", String.valueOf(d.annee()), String.valueOf(d.annee() - 1));
                for (LigneRecap l : p.lignes()) {
                    cellule(tab, l.code(), f.cellule);
                    cellule(tab, l.intitule(), f.cellule);
                    cellule(tab, l.valeur() == null ? "—" : l.valeur().toString(), f.cellule);
                    cellule(tab, l.precedent() == null ? "—" : l.precedent().toString(), f.cellule);
                }
                doc.add(tab);
            }
        } catch (DocumentException e) {
            throw new IllegalStateException("Génération PDF impossible : " + e.getMessage(), e);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            if (doc.isOpen()) doc.close();
        }
        return out.toByteArray();
    }

    private static void pageDeGarde(Document doc, DonneesDocument d, Polices f) throws DocumentException {
        Map<String, String> id = d.identite();
        centre(doc, "République Tunisienne", f.petit, 0);
        centre(doc, "Ministère de l’Enseignement Supérieur et de la Recherche Scientifique", f.petit, 0);
        centre(doc, id.get("universite"), f.normalGras, 0);
        centre(doc, id.get("etablissement"), f.normal, 70);
        centre(doc, id.get("denomination"), f.grandTitre, 6);
        centre(doc, "(" + val(id.get("acronyme")) + ")", f.grandTitre, 6);
        centre(doc, "Code de la structure : " + val(id.get("code")), f.normal, 60);
        centre(doc, d.titre().toUpperCase(Locale.FRENCH), f.couverture, 6);
        centre(doc, d.nature(), f.normalGras, 90);
        centre(doc, "Chef de la structure : " + val(id.get("chef")), f.normalGras, 2);
        centre(doc, val(id.get("fonction")), f.normal, 24);
        centre(doc, "Téléphone : " + val(id.get("telephone")) + "   ·   E-mail : " + val(id.get("email")), f.petit, 2);
        centre(doc, "Adresse : " + val(id.get("adresse")), f.petit, 40);
        centre(doc, "Document généré le " + JOUR.format(d.genereLe()) + " par " + val(d.auteur())
                + (d.avecCin() ? " — contient les CIN en clair (diffusion restreinte)" : " — CIN masqués"), f.petit, 0);
        doc.newPage();
    }

    private void titre(Document doc, String s, Polices f) throws DocumentException {
        // Pas de titre isolé en bas de page : il faut la place du titre et de quelques lignes.
        if (ecrivain != null && ecrivain.getVerticalPosition(true) - doc.bottom() < 110) doc.newPage();
        Paragraph p = new Paragraph(t(s), f.titre);
        p.setSpacingBefore(12);
        p.setSpacingAfter(6);
        p.setKeepTogether(true);
        doc.add(p);
    }

    private static void resume(Document doc, Resume r, Polices f) throws DocumentException {
        if (r == null) {
            doc.add(new Paragraph(t("Résumé non validé : il figurera dans le rapport après validation."), f.italique));
            return;
        }
        for (String[] p : List.of(new String[]{"Historique", r.historique()},
                new String[]{"Thématiques de recherche", r.thematiques()}, new String[]{"Bilan de l’année", r.bilan()})) {
            Paragraph s = new Paragraph(t(p[0]), f.sousTitre);
            s.setSpacingBefore(8);
            doc.add(s);
            Paragraph x = new Paragraph(t(p[1]), f.normal);
            x.setAlignment(Element.ALIGN_JUSTIFIED);
            doc.add(x);
        }
    }

    private static void tableau(Document doc, Rubrique r, Polices f) throws DocumentException {
        List<Colonne> cols = r.colonnes();
        float[] largeurs = new float[cols.size() + 1];
        largeurs[0] = 0.6f;
        for (int j = 0; j < cols.size(); j++) {
            largeurs[j + 1] = switch (cols.get(j).kind()) {
                case "year" -> 0.9f;
                case "date", "cin", "money" -> 1.4f;
                default -> 2.2f;
            };
        }
        PdfPTable tab = table(largeurs);
        String[] titres = new String[cols.size() + 1];
        titres[0] = "N°";
        for (int j = 0; j < cols.size(); j++) titres[j + 1] = cols.get(j).label();
        entetes(tab, f, titres);
        int n = 1;
        for (Map<String, String> l : r.lignes()) {
            cellule(tab, String.valueOf(n++), f.cellule);
            for (Colonne c : cols) cellule(tab, GenerateurWord.affichage(c, l.get(c.key())), f.cellule);
        }
        doc.add(tab);
    }

    private static void budget(Document doc, List<LigneBudget> lignes, Polices f) throws DocumentException {
        if (lignes.isEmpty()) {
            doc.add(new Paragraph(t("Budget non validé : il figurera dans le rapport après validation."), f.italique));
            return;
        }
        PdfPTable tab = table(new float[]{3f, 2f, 2f, 2f});
        entetes(tab, f, "Rubrique budgétaire", "Crédits alloués (TND)", "Crédits engagés (TND)", "Reliquat (TND)");
        BigDecimal a = BigDecimal.ZERO, g = BigDecimal.ZERO;
        for (LigneBudget l : lignes) {
            cellule(tab, l.rubrique(), f.cellule);
            cellule(tab, Formats.montant(l.alloue()), f.cellule);
            cellule(tab, Formats.montant(l.engage()), f.cellule);
            cellule(tab, Formats.montant(l.reliquat()), f.cellule);
            if (l.alloue() != null) a = a.add(l.alloue());
            if (l.engage() != null) g = g.add(l.engage());
        }
        cellule(tab, "Total", f.celluleGras);
        cellule(tab, Formats.montant(a), f.celluleGras);
        cellule(tab, Formats.montant(g), f.celluleGras);
        cellule(tab, Formats.montant(a.subtract(g)), f.celluleGras);
        doc.add(tab);
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    private static PdfPTable table(float[] largeurs) throws DocumentException {
        PdfPTable t = new PdfPTable(largeurs.length);
        t.setWidths(largeurs);
        t.setWidthPercentage(100);
        t.setSpacingBefore(4);
        t.setSpacingAfter(8);
        t.setHeaderRows(1);
        t.setSplitLate(false);
        return t;
    }

    private static void entetes(PdfPTable t, Polices f, String... titres) {
        for (String s : titres) {
            PdfPCell c = new PdfPCell(new Phrase(t(s), f.celluleGras));
            c.setBackgroundColor(FOND);
            c.setPadding(4);
            t.addCell(c);
        }
    }

    private static void cellule(PdfPTable t, String s, Font f) {
        PdfPCell c = new PdfPCell(new Phrase(t(s), f));
        c.setPadding(3);
        t.addCell(c);
    }

    private static void centre(Document doc, String s, Font f, float apres) throws DocumentException {
        Paragraph p = new Paragraph(t(val(s)), f);
        p.setAlignment(Element.ALIGN_CENTER);
        p.setSpacingAfter(apres);
        doc.add(p);
    }

    private static String val(String s) {
        return s == null || s.isBlank() ? "—" : s;
    }

    /** Texte en Windows-1252 (polices standard du PDF) : caractères absents remplacés. */
    static String t(String s) {
        if (s == null) return "";
        return s.replace('−', '-').replace(' ', ' ').replace(' ', ' ').replace(' ', ' ');
    }

    private record Polices(Font normal, Font normalGras, Font petit, Font italique, Font titre, Font sousTitre,
                           Font grandTitre, Font couverture, Font cellule, Font celluleGras) {
        Polices(BaseFont b, BaseFont g) {
            this(new Font(b, 10.5f), new Font(g, 11), new Font(b, 8.5f, Font.NORMAL, Color.DARK_GRAY),
                    new Font(b, 10.5f, Font.ITALIC, Color.DARK_GRAY), new Font(g, 14, Font.NORMAL, BLEU),
                    new Font(g, 11.5f, Font.NORMAL, BLEU), new Font(g, 17, Font.NORMAL, BLEU),
                    new Font(g, 22, Font.NORMAL, BLEU), new Font(b, 8.5f), new Font(g, 8.5f));
        }
    }

    /** Filigrane (version provisoire) et pied de page sur chaque page. */
    private static final class Decor extends PdfPageEventHelper {
        private final DonneesDocument d;
        private final BaseFont base, gras;

        Decor(DonneesDocument d, BaseFont base, BaseFont gras) {
            this.d = d;
            this.base = base;
            this.gras = gras;
        }

        @Override
        public void onEndPage(PdfWriter w, Document doc) {
            Rectangle page = doc.getPageSize();
            if (!d.finale()) {
                PdfContentByte c = w.getDirectContentUnder();
                PdfGState g = new PdfGState();
                g.setFillOpacity(0.18f);
                c.saveState();
                c.setGState(g);
                c.beginText();
                c.setColorFill(new Color(0xC0, 0, 0));
                c.setFontAndSize(gras, 46);
                c.showTextAligned(Element.ALIGN_CENTER, t(DonneesDocument.FILIGRANE), page.getWidth() / 2,
                        page.getHeight() / 2, 45);
                c.endText();
                c.restoreState();
            }
            PdfContentByte c = w.getDirectContent();
            c.beginText();
            c.setFontAndSize(base, 8);
            c.setColorFill(Color.GRAY);
            c.showTextAligned(Element.ALIGN_CENTER, t(d.identite().getOrDefault("acronyme", "") + " — " + d.titre() + " — "
                    + d.nature().toLowerCase(Locale.FRENCH) + " · page " + w.getPageNumber()), page.getWidth() / 2, 28, 0);
            c.endText();
        }
    }
}
