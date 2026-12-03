package org.projetweb.projetweb.security;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;

/**
 * Centralized role checks for administration, direction, and report management.
 */
public final class AdminAccess {

    private AdminAccess() {}

    public static boolean isSuperAdmin(Compte c) {
        return c != null && c.getRole() == Role.ROLE_ADMIN;
    }

    public static boolean isDirector(Compte c) {
        return c != null && c.getRole() == Role.ROLE_DIRECTEUR;
    }

    public static boolean isGestionnaire(Compte c) {
        return c != null && c.getRole() == Role.ROLE_GESTIONNAIRE;
    }

    public static boolean isAdminOrDirecteur(Compte c) {
        return isSuperAdmin(c) || isDirector(c);
    }

    public static boolean canValidateReport(Compte c) {
        return isSuperAdmin(c) || isDirector(c) || isGestionnaire(c);
    }

    public static boolean canManageCampaigns(Compte c) {
        return isSuperAdmin(c) || isDirector(c);
    }

    public static boolean isResearcher(Compte c) {
        return c != null && c.getRole() == Role.ROLE_MODERATEUR;
    }
}
