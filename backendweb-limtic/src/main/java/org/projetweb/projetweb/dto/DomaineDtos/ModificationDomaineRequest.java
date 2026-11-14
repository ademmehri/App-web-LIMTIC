package org.projetweb.projetweb.dto.DomaineDtos;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ModificationDomaineRequest {

    @Size(max = 100)
    private String nom;

    @Size(max = 500)
    private String description;
}