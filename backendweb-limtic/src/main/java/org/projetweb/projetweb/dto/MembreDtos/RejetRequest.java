package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RejetRequest(@NotBlank @Size(max = 500) String motif) {}