package org.projetweb.projetweb.service;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Mot de passe provisoire : 12 caracteres, sans caracteres ambigus (0/O, 1/l/I). */
final class MotDePasseProvisoire {

    private static final String MAJ = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String MIN = "abcdefghijkmnopqrstuvwxyz";
    private static final String CHIFFRES = "23456789";
    private static final String TOUS = MAJ + MIN + CHIFFRES;
    private static final int LONGUEUR = 12;
    private static final SecureRandom RANDOM = new SecureRandom();

    private MotDePasseProvisoire() {}

    static String generer() {
        List<Character> caracteres = new ArrayList<>();
        caracteres.add(tirer(MAJ));
        caracteres.add(tirer(MIN));
        caracteres.add(tirer(CHIFFRES));
        while (caracteres.size() < LONGUEUR) caracteres.add(tirer(TOUS));
        Collections.shuffle(caracteres, RANDOM);

        StringBuilder sb = new StringBuilder();
        caracteres.forEach(sb::append);
        return sb.toString();
    }

    private static char tirer(String alphabet) {
        return alphabet.charAt(RANDOM.nextInt(alphabet.length()));
    }
}