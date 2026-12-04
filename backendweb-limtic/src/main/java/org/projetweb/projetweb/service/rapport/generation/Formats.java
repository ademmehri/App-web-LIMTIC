package org.projetweb.projetweb.service.rapport.generation;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;

/** Formats d'affichage communs aux générateurs (dates JJ/MM/AAAA, montants en dinars à 3 décimales). */
final class Formats {

    private Formats() {}

    private static final DateTimeFormatter JJMMAAAA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    static String date(String iso) {
        if (iso == null || iso.length() < 10) return iso;
        try {
            return LocalDate.parse(iso.substring(0, 10)).format(JJMMAAAA);
        } catch (DateTimeParseException e) {
            return iso;
        }
    }

    static String montant(BigDecimal v) {
        if (v == null) return "—";
        DecimalFormatSymbols s = DecimalFormatSymbols.getInstance(Locale.FRENCH);
        s.setGroupingSeparator(' ');
        DecimalFormat f = new DecimalFormat("#,##0.000", s);
        return f.format(v);
    }
}
