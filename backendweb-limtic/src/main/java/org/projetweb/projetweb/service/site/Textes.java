package org.projetweb.projetweb.service.site;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/** Normalisation des textes saisis (espaces, caractères de contrôle, longueur maximale). */
public final class Textes {

    private Textes() {}

    /** Texte nettoyé, ou {@code null} s'il est vide. Refuse (400) un texte trop long. */
    public static String ouNull(String valeur, int max, String champ) {
        if (valeur == null) return null;
        String t = valeur.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "").trim();
        if (t.isEmpty()) return null;
        if (t.length() > max) {
            throw new IllegalArgumentException(champ + " : " + max + " caractères au plus.");
        }
        return t;
    }

    /** Comme {@link #ouNull}, mais une chaîne vide plutôt que {@code null}. */
    public static String ouVide(String valeur, int max, String champ) {
        String t = ouNull(valeur, max, champ);
        return t == null ? "" : t;
    }

    public static <T> List<T> liste(Collection<T> valeurs, int max, String champ) {
        if (valeurs == null) return new ArrayList<>();
        if (valeurs.size() > max) {
            throw new IllegalArgumentException(champ + " : " + max + " éléments au plus.");
        }
        return new ArrayList<>(valeurs);
    }
}
