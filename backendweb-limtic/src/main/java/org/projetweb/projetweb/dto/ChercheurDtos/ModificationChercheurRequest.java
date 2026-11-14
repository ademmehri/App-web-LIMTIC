package org.projetweb.projetweb.dto.ChercheurDtos;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ModificationChercheurRequest {

    // ── Infos Compte (modifiables) ─────────────────
    @Size(max = 100)
    private String nom;

    @Size(max = 100)
    private String prenom;

    // ── Infos Chercheur (modifiables) ──────────────
    @Size(max = 20)
    private String telephone;

    @Size(max = 200)
    private String institution;

    private List<Long> domaineIds;
}
