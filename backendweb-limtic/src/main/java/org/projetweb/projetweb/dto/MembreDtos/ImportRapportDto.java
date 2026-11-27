package org.projetweb.projetweb.dto.MembreDtos;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ImportRapportDto(
        String categorie,
        int total,
        int importees,
        int rejetees,
        int doublons,
        List<String> colonnesIgnorees,
        String avertissement,
        List<LigneImportDto> lignes) {}