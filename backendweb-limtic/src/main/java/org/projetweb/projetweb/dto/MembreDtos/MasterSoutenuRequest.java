package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record MasterSoutenuRequest(
        Integer anneeSoutenance,
        Integer anneePremiereInscription,
        String sujet,
        List<Long> encadrantIds,
        Long etudiantId,
        LocalDate dateSoutenance,
        @Size(max = 50) String mention) {}