package org.projetweb.projetweb.dto.IADto;

public record SemanticSearchResult(
        Long id,
        String titre,
        double score,
        String extrait
) {}