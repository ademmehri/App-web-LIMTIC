package org.projetweb.projetweb.security;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Droits du rapport par rôle : super-admin, directeur, gestionnaire, chercheur, utilisateur. */
class AdminAccessTest {

    private static Compte avec(Role r) {
        return Compte.builder().email("x@demo.tn").role(r).build();
    }

    @Test
    void directeurEtAdminGerentLesCampagnes() {
        assertTrue(AdminAccess.canManageCampaigns(avec(Role.ROLE_ADMIN)));
        assertTrue(AdminAccess.canManageCampaigns(avec(Role.ROLE_DIRECTEUR)));
        assertFalse(AdminAccess.canManageCampaigns(avec(Role.ROLE_GESTIONNAIRE)));
        assertFalse(AdminAccess.canManageCampaigns(avec(Role.ROLE_MODERATEUR)));
    }

    @Test
    void gestionnaireValideMaisNeForcePas() {
        assertTrue(AdminAccess.canValidateReport(avec(Role.ROLE_GESTIONNAIRE)));
        assertFalse(AdminAccess.isSuperAdmin(avec(Role.ROLE_GESTIONNAIRE)));
    }

    @Test
    void chercheurEtUtilisateurNeValidentPas() {
        assertFalse(AdminAccess.canValidateReport(avec(Role.ROLE_MODERATEUR)));
        assertFalse(AdminAccess.canValidateReport(avec(Role.ROLE_UTILISATEUR)));
        assertFalse(AdminAccess.canValidateReport(null));
    }

    @Test
    void seulLeSuperAdminForceUnPassage() {
        assertTrue(AdminAccess.isSuperAdmin(avec(Role.ROLE_ADMIN)));
        assertFalse(AdminAccess.isSuperAdmin(avec(Role.ROLE_DIRECTEUR)));
    }
}
