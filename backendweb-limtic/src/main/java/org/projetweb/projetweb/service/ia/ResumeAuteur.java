package org.projetweb.projetweb.service.ia;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Résumé et mots-clés tels que l'auteur les a écrits, lus directement dans le texte d'un article
 * (sections « Résumé » / « Abstract », ligne « Mots-clés » / « Keywords » / « Index Terms »), sans IA :
 * fidèle à l'article, rapide, et indépendant de l'humeur du modèle.
 */
public final class ResumeAuteur {

    /** Limite du champ « Résumé » d'une publication. */
    public static final int MAX_RESUME = 2000;
    public static final int MAX_MOTS_CLES = 10;

    public record Extrait(String resumeFr, String resumeEn, List<String> motsCles) {
        /** Le résumé à proposer : français s'il existe, sinon anglais. */
        public String resume() {
            return resumeFr != null ? resumeFr : resumeEn;
        }
    }

    private static final String TITRE_FR = "r[ée]sum[ée]";
    private static final String TITRE_EN = "abstract";
    private static final String MOTS = "mots?[- ]cl[ée]s|keywords?|key words|index terms";
    /** Début d'un intitulé de section : tout ce qui suit un résumé et le termine. */
    private static final Pattern FIN = Pattern.compile(
            "(?im)^\\s*(?:" + TITRE_FR + "|" + TITRE_EN + "|" + MOTS
                    + "|(?:1|i)\\.?\\s+introduction|introduction)\\b");
    private static final Pattern LIGNE_MOTS = Pattern.compile(
            "(?im)^\\s*(?:" + MOTS + ")\\s*[:\\-—–]?\\s*(.+?)\\s*$");

    private ResumeAuteur() {}

    public static Extrait extraire(String texte) {
        if (texte == null || texte.isBlank()) return new Extrait(null, null, List.of());
        String t = texte.replace("\r\n", "\n").replace('\r', '\n');
        return new Extrait(section(t, TITRE_FR), section(t, TITRE_EN), motsCles(t));
    }

    /** Texte sous l'intitulé (seul sur sa ligne, ou suivi de « : » / « — »), jusqu'à l'intitulé suivant. */
    static String section(String t, String titre) {
        Matcher m = Pattern.compile("(?im)^\\s*" + titre + "\\s*(?:[:\\-—–.]\\s*|\\s*$)").matcher(t);
        if (!m.find()) return null;
        String suite = t.substring(m.end());
        Matcher fin = FIN.matcher(suite);
        String corps = fin.find() ? suite.substring(0, fin.start()) : suite;
        corps = corps.replaceAll("-\\n(?=\\p{Ll})", "").replaceAll("\\s+", " ").trim();
        if (corps.length() < 80) return null; // un intitulé de table des matières, pas un résumé
        return couper(corps, MAX_RESUME);
    }

    static List<String> motsCles(String t) {
        Matcher m = LIGNE_MOTS.matcher(t);
        if (!m.find()) return List.of();
        Set<String> vus = new LinkedHashSet<>();
        List<String> out = new ArrayList<>();
        for (String brut : m.group(1).split("\\s*[;,·•]\\s*")) {
            String k = brut.replaceAll("[.\\s]+$", "").trim();
            if (k.length() < 2 || k.length() > 60) continue;
            if (vus.add(k.toLowerCase(Locale.ROOT)) && out.size() < MAX_MOTS_CLES) out.add(k);
        }
        return out;
    }

    /** Coupé à la dernière phrase entière sous la limite. */
    public static String couper(String s, int max) {
        if (s.length() <= max) return s;
        int fin = s.lastIndexOf(". ", max - 1);
        return fin > max / 2 ? s.substring(0, fin + 1) : s.substring(0, max).trim();
    }
}
