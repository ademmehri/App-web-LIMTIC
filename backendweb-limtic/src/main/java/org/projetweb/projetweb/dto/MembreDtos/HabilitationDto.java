package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.model.enums.NatureHabilitation;
import org.projetweb.projetweb.model.enums.StatutValidation;

import java.time.LocalDateTime;

public record HabilitationDto(
        Long id,
        String titre,
        MembreSimpleDto titulaire,
        Integer anneeSoutenance,
        MembreSimpleDto encadreur,
        NatureHabilitation nature,
        StatutValidation statutValidation,
        Integer anneeReference,
        String motifRejet,
        String validePar,
        LocalDateTime valideLe) {}