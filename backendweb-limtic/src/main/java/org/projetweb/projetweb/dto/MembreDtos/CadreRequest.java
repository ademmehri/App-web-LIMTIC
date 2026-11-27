package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CadreRequest(
        @Size(max = 100) String nom,
        @Size(max = 100) String prenom,
        @Pattern(regexp = "^\\d{8}$", message = "Le CIN doit contenir exactement 8 chiffres") String cin,
        Long etablissementId,
        @Size(max = 100) String grade,
        LocalDate dateEntree,
        LocalDate dateSortie,
        @Size(max = 300) String photoUrl) {}