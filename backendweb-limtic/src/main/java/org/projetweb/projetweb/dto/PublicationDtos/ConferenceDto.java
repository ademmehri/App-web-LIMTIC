package org.projetweb.projetweb.dto.PublicationDtos;

import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;

public record ConferenceDto(
        Long id,
        String nom,
        String acronyme,
        ClasseCore coreRank,
        Indexation indexation,
        String sourceClassement) {
}
