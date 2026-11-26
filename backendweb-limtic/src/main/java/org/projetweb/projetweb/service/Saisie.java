package org.projetweb.projetweb.service;

import java.util.Arrays;

final class Saisie {

    private Saisie() {}

    static boolean renseigne(String s) {
        return s != null && !s.isBlank();
    }

    static void exiger(String valeur, String libelle) {
        if (!renseigne(valeur)) {
            throw new IllegalArgumentException(libelle + " est obligatoire.");
        }
    }

    static boolean correspond(String q, String... champs) {
        if (!renseigne(q)) return true;
        String texte = String.join(" ",
                Arrays.stream(champs).map(c -> c == null ? "" : c).toList());
        return texte.toLowerCase().contains(q.trim().toLowerCase());
    }
}