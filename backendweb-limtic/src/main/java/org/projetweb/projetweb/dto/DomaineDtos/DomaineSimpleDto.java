package org.projetweb.projetweb.dto.DomaineDtos;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class DomaineSimpleDto {
    private Long   id;
    private String nom;
    private String description;
}
