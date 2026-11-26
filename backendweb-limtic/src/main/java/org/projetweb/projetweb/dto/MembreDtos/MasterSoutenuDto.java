package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.model.enums.StatutValidation;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record MasterSoutenuDto(
        Long id,
        Integer anneeSoutenance,
        Integer anneePremiereInscription,
        String sujet,
        List<MembreSimpleDto> encadrants,
        MembreSimpleDto etudiant,
        LocalDate dateSoutenance,
        String mention,
        StatutValidation statutValidation,
        Integer anneeReference,
        String motifRejet,
        String validePar,
        LocalDateTime valideLe) {}