package org.projetweb.projetweb.dto.MembreDtos;

import java.time.LocalDate;

public record CadreAdminDto(
        Long id,
        String nom,
        String prenom,
        String cin,
        EtablissementRefDto etablissement,
        String grade,
        LocalDate dateEntree,
        LocalDate dateSortie,
        String photoUrl) {}