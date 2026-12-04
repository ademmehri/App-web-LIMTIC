package org.projetweb.projetweb.model.rapport;

/** Étapes d'une campagne du rapport annuel (cahier des charges, partie 2). */
public enum EtapeCampagne {
    PREPARATION, SAISIE, REVUE, CLOTUREE;

    /** Étape suivante du cycle normal, {@code null} après la clôture. */
    public EtapeCampagne suivante() {
        return switch (this) {
            case PREPARATION -> SAISIE;
            case SAISIE -> REVUE;
            case REVUE -> CLOTUREE;
            case CLOTUREE -> null;
        };
    }
}
