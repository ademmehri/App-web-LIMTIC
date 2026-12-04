package org.projetweb.projetweb.dto.MembreDtos;

import java.time.LocalDate;

public record CadreAdminDto(
        Long id,
        String nom,
        String prenom,
        /** CIN masqué (« •••• 1234 ») ; le CIN en clair : GET /api/admin/{type}/{id}/cin (journalisé). */
        String cinMasque,
        EtablissementRefDto etablissement,
        String grade,
        LocalDate dateEntree,
        LocalDate dateSortie,
        String photoUrl) {}