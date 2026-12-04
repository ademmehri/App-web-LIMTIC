package org.projetweb.projetweb.model.audit;

import java.util.Locale;

/** Type de l'élément concerné (« entite » côté front). */
public enum TypeAudit {
    CHERCHEUR, DOCTORANT, MASTERIEN, CADRE, PUBLICATION, EVENEMENT, PROJET, AXE, COMPTE, RAPPORT, PARAMETRES,
    ACTUALITE, MESSAGE,
    /** Ajouts du back (fiches d'Iheb sans type propre côté front, conventions de Brahim, journal lui-même). */
    THESE, HABILITATION, MASTER_SOUTENU, CONVENTION, AUDIT;

    /** Type d'une catégorie du WorkflowService ({@code doctorants}, {@code ouvrages}…). */
    public static TypeAudit deCategorie(String categorie) {
        if (categorie == null) return RAPPORT;
        return switch (categorie.toLowerCase(Locale.ROOT)) {
            case "chercheurs" -> CHERCHEUR;
            case "doctorants" -> DOCTORANT;
            case "masteriens" -> MASTERIEN;
            case "cadres" -> CADRE;
            case "theses" -> THESE;
            case "habilitations" -> HABILITATION;
            case "masters-soutenus" -> MASTER_SOUTENU;
            default -> RAPPORT; // formulaires et lignes du rapport (F1, F2, F7 à F11, F15 à F18)
        };
    }
}
