package org.projetweb.projetweb.dto.PublicationDtos;

import org.projetweb.projetweb.model.enums.QuartileJournal;

public record JournalDto(
        Long id,
        String nom,
        String issn,
        String editeur,
        QuartileJournal quartile,
        Double impactFactor,
        Double snip,
        String sourceClassement) {
}
