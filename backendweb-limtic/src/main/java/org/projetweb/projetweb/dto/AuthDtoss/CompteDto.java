package org.projetweb.projetweb.dto.AuthDtoss;

import org.projetweb.projetweb.model.Compte;

import java.time.LocalDateTime;

/**
 * Compte tel qu'il est renvoyé par l'API : jamais de mot de passe ni de hash.
 * Format attendu par le front (models/compte.model.ts).
 */
public record CompteDto(
        Long id,
        String nom,
        String prenom,
        String email,
        String role,
        boolean actif,
        LocalDateTime dateCreation) {

    public static CompteDto de(Compte c) {
        return new CompteDto(c.getId(), c.getNom(), c.getPrenom(), c.getEmail(),
                c.getRole() == null ? null : c.getRole().name(), c.isActif(), c.getDateCreation());
    }
}
