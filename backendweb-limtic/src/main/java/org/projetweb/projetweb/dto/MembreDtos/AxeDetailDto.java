package org.projetweb.projetweb.dto.MembreDtos;

import java.util.List;

public record AxeDetailDto(
        Long id,
        String nom,
        String description,
        List<MembreSimpleDto> responsables,
        List<MembreSimpleDto> membres) {}