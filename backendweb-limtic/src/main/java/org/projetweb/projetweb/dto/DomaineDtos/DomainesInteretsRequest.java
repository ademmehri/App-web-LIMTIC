package org.projetweb.projetweb.dto.DomaineDtos;

import lombok.Data;
import jakarta.validation.constraints.NotNull;
import java.util.List;

@Data
public class DomainesInteretsRequest {

    @NotNull(message = "La liste des domaines ne peut pas être nulle.")
    private List<Long> domaineIds; // IDs des domaines sélectionnés
}
