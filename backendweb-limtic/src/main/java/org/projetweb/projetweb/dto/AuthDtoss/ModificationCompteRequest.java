package org.projetweb.projetweb.dto.AuthDtoss;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** PUT /api/admin/comptes/{id} et PUT /api/compte/moi : { "nom", "prenom", "email" }. */
public record ModificationCompteRequest(
        @NotBlank(message = "Le nom est obligatoire.") @Size(max = 100) String nom,
        @NotBlank(message = "Le prénom est obligatoire.") @Size(max = 100) String prenom,
        @NotBlank(message = "L'e-mail est obligatoire.") @Email(message = "E-mail invalide.") @Size(max = 150) String email) {
}
