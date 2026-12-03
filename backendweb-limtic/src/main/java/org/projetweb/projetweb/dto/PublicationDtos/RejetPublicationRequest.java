package org.projetweb.projetweb.dto.PublicationDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RejetPublicationRequest(
        @NotBlank(message = "Le motif de rejet est obligatoire")
        @Size(max = 500, message = "Le motif ne doit pas dépasser 500 caractères")
        String motif) {
}
