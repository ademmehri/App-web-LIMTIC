package org.projetweb.projetweb.dto.ChercheurDtos;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.projetweb.projetweb.model.enums.CategorieMembre;
import org.projetweb.projetweb.model.enums.StatutChercheur;

import java.time.LocalDate;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreationChercheurRequest {

    // ── Infos Compte ──────────────────────────────
    @NotBlank @Size(max = 100)
    private String nom;

    @NotBlank @Size(max = 100)
    private String prenom;

    @NotBlank @Email
    private String email;

    @NotBlank @Size(min = 8)
    private String motDePasse;

    // ── Infos Chercheur (obligatoires) ────────────
    @NotBlank @Size(max = 20)
    private String telephone;

    @NotBlank @Size(max = 200)
    private String institution;

    @NotEmpty
    private List<Long> domaineIds;

    // ── Profil enrichi (optionnel) ────────────────
    @Size(max = 100) private String grade;
    @Size(max = 150) private String specialite;
    @Size(max = 50) private String bureau;
    @Size(max = 100) private String orcid;
    @Size(max = 300) private String googleScholarUrl;
    @Size(max = 300) private String researchGateUrl;
    @Size(max = 300) private String linkedinUrl;
    private String biographie;
    @Size(max = 300) private String photoUrl;
    private StatutChercheur statut;
    private CategorieMembre categorie;
    private LocalDate dateEntree;
    private LocalDate dateSortie;
    private Long etablissementId;

    @Pattern(regexp = "^\\d{8}$", message = "Le CIN doit contenir exactement 8 chiffres")
    private String cin;

    private Boolean directeur;
    private String motDuDirecteur;
    private Boolean motDePasseProvisoire;
}