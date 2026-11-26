package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.Corps;

public record GradeCorpsRequest(
        @NotBlank @Size(max = 100) String grade,
        @NotNull Corps corps) {}