package org.projetweb.projetweb.service;

import java.text.Normalizer;
import java.util.Locale;

/** Normalisation des titres pour détecter les doublons (H-08) : sans accents, ponctuation ni casse. */
public final class TitreNormaliseur {

    private TitreNormaliseur() {
    }

    /** @return le titre normalisé, ou null s'il ne contient aucun caractère exploitable. */
    public static String normaliser(String titre) {
        if (titre == null) {
            return null;
        }
        String s = Normalizer.normalize(titre, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        s = s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        return s.isEmpty() ? null : s;
    }
}
