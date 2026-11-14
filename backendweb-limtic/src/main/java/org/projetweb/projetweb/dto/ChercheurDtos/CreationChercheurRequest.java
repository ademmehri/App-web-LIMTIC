package org.projetweb.projetweb.dto.ChercheurDtos;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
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
public class CreationChercheurRequest {

    // ── Infos Compte ──────────────────────────────
    @NotBlank
    @Size(max = 100)
    private String nom;

    @NotBlank
    @Size(max = 100)
    private String prenom;

    @NotBlank
    @Email
    private String email;

    @NotBlank
    @Size(min = 8)
    private String motDePasse;

    // ── Infos Chercheur ───────────────────────────
    @NotBlank
    @Size(max = 20)
    private String telephone;

    @NotBlank
    @Size(max = 200)
    private String institution;

    @NotEmpty
    private List<Long> domaineIds;
}
