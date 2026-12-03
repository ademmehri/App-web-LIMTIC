package org.projetweb.projetweb.service;

import java.text.Normalizer;
import java.util.*;

/**
 * Lecture tolérante d'un CSV de référentiel (export Scimago, liste CORE ou fichier maison) :
 * séparateur détecté (« ; », « , » ou tabulation), BOM ignoré, guillemets et guillemets doublés,
 * retours à la ligne dans les champs entre guillemets. Les en-têtes sont normalisés
 * (minuscules, sans accents ni ponctuation) pour retrouver les colonnes quel que soit leur libellé exact.
 */
public final class CsvReferentielParser {

    /** @param numero numéro d'enregistrement dans le fichier (l'en-tête est le n°1). */
    public record Ligne(int numero, Map<String, String> valeurs) {
    }

    private CsvReferentielParser() {
    }

    public static List<Ligne> lire(String contenu) {
        if (contenu == null || contenu.isBlank()) {
            return List.of();
        }
        String texte = contenu.startsWith("\uFEFF") ? contenu.substring(1) : contenu;
        List<List<String>> enregistrements = decouper(texte, detecterSeparateur(texte));
        if (enregistrements.isEmpty()) {
            return List.of();
        }
        List<String> entetes = new ArrayList<>();
        for (String e : enregistrements.get(0)) {
            entetes.add(normaliserEntete(e));
        }
        List<Ligne> lignes = new ArrayList<>();
        for (int i = 1; i < enregistrements.size(); i++) {
            List<String> champs = enregistrements.get(i);
            Map<String, String> valeurs = new LinkedHashMap<>();
            boolean vide = true;
            for (int c = 0; c < entetes.size(); c++) {
                String v = c < champs.size() ? champs.get(c).trim() : "";
                if (!v.isEmpty()) {
                    vide = false;
                    if (!entetes.get(c).isEmpty()) {
                        valeurs.putIfAbsent(entetes.get(c), v);
                    }
                }
            }
            if (!vide) {
                lignes.add(new Ligne(i + 1, valeurs));
            }
        }
        return lignes;
    }

    /** Première valeur non vide parmi les colonnes demandées (noms déjà normalisés), sinon null. */
    public static String valeur(Map<String, String> ligne, String... colonnes) {
        for (String c : colonnes) {
            String v = ligne.get(c);
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return null;
    }

    static String normaliserEntete(String s) {
        String n = Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return n.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim();
    }

    private static char detecterSeparateur(String texte) {
        int pointVirgule = 0, virgule = 0, tab = 0;
        boolean entreGuillemets = false;
        for (int i = 0; i < texte.length(); i++) {
            char c = texte.charAt(i);
            if (c == '"') {
                entreGuillemets = !entreGuillemets;
            } else if (!entreGuillemets) {
                if (c == '\n' || c == '\r') break;
                if (c == ';') pointVirgule++;
                else if (c == ',') virgule++;
                else if (c == '\t') tab++;
            }
        }
        if (pointVirgule >= virgule && pointVirgule >= tab && pointVirgule > 0) return ';';
        if (tab > virgule) return '\t';
        return ',';
    }

    private static List<List<String>> decouper(String texte, char sep) {
        List<List<String>> enregistrements = new ArrayList<>();
        List<String> courant = new ArrayList<>();
        StringBuilder champ = new StringBuilder();
        boolean entreGuillemets = false;
        boolean contenuDansEnregistrement = false;

        for (int i = 0; i < texte.length(); i++) {
            char c = texte.charAt(i);
            if (entreGuillemets) {
                if (c == '"') {
                    if (i + 1 < texte.length() && texte.charAt(i + 1) == '"') {
                        champ.append('"');
                        i++;
                    } else {
                        entreGuillemets = false;
                    }
                } else {
                    champ.append(c);
                }
                continue;
            }
            if (c == '"') {
                entreGuillemets = true;
                contenuDansEnregistrement = true;
            } else if (c == sep) {
                courant.add(champ.toString());
                champ.setLength(0);
                contenuDansEnregistrement = true;
            } else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < texte.length() && texte.charAt(i + 1) == '\n') {
                    i++;
                }
                if (contenuDansEnregistrement || champ.length() > 0) {
                    courant.add(champ.toString());
                    enregistrements.add(courant);
                }
                courant = new ArrayList<>();
                champ.setLength(0);
                contenuDansEnregistrement = false;
            } else {
                champ.append(c);
                contenuDansEnregistrement = true;
            }
        }
        if (contenuDansEnregistrement || champ.length() > 0) {
            courant.add(champ.toString());
            enregistrements.add(courant);
        }
        return enregistrements;
    }
}
