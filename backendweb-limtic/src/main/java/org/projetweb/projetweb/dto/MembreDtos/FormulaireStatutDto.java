package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.model.enums.StatutValidation;

import java.time.LocalDateTime;

public record FormulaireStatutDto(
        String categorie,
        Long id,
        StatutValidation statutValidation,
        Integer anneeReference,
        String motifRejet,
        String validePar,
        LocalDateTime valideLe) {}