package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.model.enums.StatutValidation;

public record FormulaireResumeDto(
        String categorie,
        Long id,
        String libelle,
        StatutValidation statutValidation,
        Integer anneeReference,
        String creePar) {}