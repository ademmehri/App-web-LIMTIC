package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EtablissementRequest(
        @NotBlank @Size(max = 200) String nom,
        @Size(max = 200) String universite,
        @Size(max = 100) String ville) {}