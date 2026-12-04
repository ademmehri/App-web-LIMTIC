package org.projetweb.projetweb.model.audit;

/**
 * Actions du journal d'audit. Les dix premières sont celles de {@code audit.model.ts} (front) ;
 * les suivantes précisent la génération du rapport, les paramètres et les connexions.
 */
public enum ActionAudit {
    CREATION,
    MODIFICATION,
    SUPPRESSION,
    VALIDATION,
    REJET,
    CONNEXION,
    EXPORT,
    TELECHARGEMENT,
    IMPORT,
    /** Pilotage du rapport : étape de campagne, réouverture, reprise N-1, « Néant », contrôles… */
    RAPPORT,
    /** Génération d'une version du rapport (DOCX, PDF, XLSX, ZIP). */
    GENERATION,
    /** Paramètres du site, du laboratoire, des pages légales et des correspondances. */
    PARAMETRES,
    /** Connexion refusée (identifiants invalides ou compte désactivé). */
    CONNEXION_ECHOUEE,
    DECONNEXION
}
