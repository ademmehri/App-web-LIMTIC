package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.NatureHabilitation;

public record HabilitationRequest(
        @Size(max = 500) String titre,
        Long titulaireId,
        Integer anneeSoutenance,
        Long encadreurId,
        NatureHabilitation nature) {}