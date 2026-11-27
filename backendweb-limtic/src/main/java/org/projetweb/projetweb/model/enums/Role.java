package org.projetweb.projetweb.model.enums;

/**
 * Rôles des comptes.
 * <p>
 * Hiérarchie (voir {@code SecurityConfig#roleHierarchy}) : {@code ROLE_DIRECTEUR} hérite de
 * {@code ROLE_ADMIN} et de {@code ROLE_MODERATEUR}. Le directeur est le super-administrateur.
 */
public enum Role {
    ROLE_ADMIN,
    ROLE_MODERATEUR, // c'est le chercheur
    ROLE_UTILISATEUR,
    /** Directeur du laboratoire : tout ce que fait l'administrateur, plus le pilotage (campagnes, clôture…). */
    ROLE_DIRECTEUR;

    /** Administrateur ou directeur : voit et modifie tous les contenus. */
    public boolean estStaff() {
        return this == ROLE_ADMIN || this == ROLE_DIRECTEUR;
    }
}
