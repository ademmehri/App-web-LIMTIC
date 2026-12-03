package org.projetweb.projetweb.dto.ReferentielDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.QuartileJournal;

public record JournalRequest(
        @NotBlank(message = "Le nom du journal est obligatoire")
        @Size(max = 255) String nom,
        @Size(max = 20) String issn,
        @Size(max = 200) String editeur,
        QuartileJournal quartile,
        Double impactFactor,
        Double snip,
        @Size(max = 50) String sourceClassement) {
}
