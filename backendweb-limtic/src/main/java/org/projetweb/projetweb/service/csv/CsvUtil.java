package org.projetweb.projetweb.service.csv;

import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import java.util.stream.Collectors;

public final class CsvUtil {

    public static final char SEPARATEUR = ';';
    public static final int MAX_LIGNES = 5000;

    private CsvUtil() {}

    /** Une ligne de donnees ; les colonnes sont retrouvees sans tenir compte des accents ni de la casse. */
    public static final class Ligne {
        private final int numero;
        private final Map<String, String> valeurs;

        Ligne(int numero, Map<String, String> valeurs) {
            this.numero = numero;
            this.valeurs = valeurs;
        }

        public int numero() {
            return numero;
        }

        public String get(String colonne) {
            return valeurs.getOrDefault(normaliser(colonne), "");
        }

        /** Ligne construite à partir de valeurs déjà associées (assistant d'import du front). */
        public static Ligne de(int numero, Map<String, String> valeurs) {
            Map<String, String> v = new HashMap<>();
            valeurs.forEach((k, x) -> v.put(normaliser(k), x == null ? "" : x.trim()));
            return new Ligne(numero, v);
        }
    }

    public record Fichier(Set<String> entetes, List<Ligne> lignes) {}

    public static String normaliser(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase()
                .replaceAll("[^a-z0-9]", "");
    }

    // ─── Lecture ───────────────────────────────────────────────────────────

    public static Fichier lire(byte[] contenu) {
        String texte = new String(contenu, StandardCharsets.UTF_8);
        if (texte.startsWith("\uFEFF")) texte = texte.substring(1);
        if (texte.isBlank()) throw new IllegalArgumentException("Le fichier est vide.");

        List<List<String>> lignes = decouper(texte, detecterSeparateur(texte));
        lignes.removeIf(l -> l.stream().allMatch(String::isBlank));
        if (lignes.size() < 2) {
            throw new IllegalArgumentException(
                    "Le fichier doit contenir un en-tête et au moins une ligne de données.");
        }
        if (lignes.size() - 1 > MAX_LIGNES) {
            throw new IllegalArgumentException("Trop de lignes (maximum " + MAX_LIGNES + ").");
        }

        List<String> entetes = lignes.get(0).stream().map(CsvUtil::normaliser).toList();
        List<Ligne> resultat = new ArrayList<>();
        for (int i = 1; i < lignes.size(); i++) {
            List<String> valeurs = lignes.get(i);
            Map<String, String> m = new HashMap<>();
            for (int j = 0; j < entetes.size(); j++) {
                m.put(entetes.get(j), j < valeurs.size() ? valeurs.get(j).trim() : "");
            }
            resultat.add(new Ligne(i, m));
        }
        return new Fichier(new LinkedHashSet<>(entetes), resultat);
    }

    private static char detecterSeparateur(String texte) {
        int fin = texte.indexOf('\n');
        String premiere = fin < 0 ? texte : texte.substring(0, fin);
        long pv = premiere.chars().filter(c -> c == ';').count();
        long v = premiere.chars().filter(c -> c == ',').count();
        long tab = premiere.chars().filter(c -> c == '\t').count();
        if (tab > pv && tab > v) return '\t';
        return v > pv ? ',' : ';';
    }

    private static List<List<String>> decouper(String t, char sep) {
        List<List<String>> sortie = new ArrayList<>();
        List<String> ligne = new ArrayList<>();
        StringBuilder cellule = new StringBuilder();
        boolean guillemets = false;

        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (guillemets) {
                if (c == '"') {
                    if (i + 1 < t.length() && t.charAt(i + 1) == '"') {
                        cellule.append('"');
                        i++;
                    } else {
                        guillemets = false;
                    }
                } else {
                    cellule.append(c);
                }
            } else if (c == '"') {
                guillemets = true;
            } else if (c == sep) {
                ligne.add(cellule.toString());
                cellule.setLength(0);
            } else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < t.length() && t.charAt(i + 1) == '\n') i++;
                ligne.add(cellule.toString());
                cellule.setLength(0);
                sortie.add(ligne);
                ligne = new ArrayList<>();
            } else {
                cellule.append(c);
            }
        }
        if (guillemets) throw new IllegalArgumentException("Guillemets non fermés dans le fichier.");
        if (cellule.length() > 0 || !ligne.isEmpty()) {
            ligne.add(cellule.toString());
            sortie.add(ligne);
        }
        return sortie;
    }

    // ─── Ecriture ──────────────────────────────────────────────────────────

    /** UTF-8 avec BOM (ouverture correcte dans Excel), separateur ';'. */
    public static byte[] ecrire(List<String> entetes, List<List<String>> lignes) {
        String sep = String.valueOf(SEPARATEUR);
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append(String.join(sep, entetes)).append("\r\n");
        for (List<String> l : lignes) {
            sb.append(l.stream().map(CsvUtil::echapper).collect(Collectors.joining(sep))).append("\r\n");
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    static String echapper(String valeur) {
        if (valeur == null) return "";
        String s = valeur;
        // protection contre l'injection de formules (Excel / LibreOffice)
        if (!s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0 && !s.matches("^[+-]?\\d[\\d\\s.,]*$")) {
            s = "'" + s;
        }
        if (s.contains(";") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
            s = "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}