package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record TheseRequest(
        @Size(max = 500) String titre,
        Integer anneeSoutenance,
        Integer anneePremiereInscription,
        String sujet,
        List<Long> encadrantIds,
        Long doctorantId,
        LocalDate dateSoutenance,
        @Size(max = 50) String mention) {}