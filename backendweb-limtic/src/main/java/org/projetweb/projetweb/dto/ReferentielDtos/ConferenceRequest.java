package org.projetweb.projetweb.dto.ReferentielDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;

public record ConferenceRequest(
        @NotBlank(message = "Le nom de la conférence est obligatoire")
        @Size(max = 255) String nom,
        @Size(max = 50) String acronyme,
        ClasseCore coreRank,
        Indexation indexation,
        @Size(max = 50) String sourceClassement) {
}
