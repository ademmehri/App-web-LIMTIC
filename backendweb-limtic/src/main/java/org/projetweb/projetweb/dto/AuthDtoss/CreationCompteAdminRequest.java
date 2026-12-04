package org.projetweb.projetweb.dto.AuthDtoss;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.projetweb.projetweb.model.enums.Role;

@Data
public class CreationCompteAdminRequest {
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

    private Role role;

    /** Mot de passe à changer à la première connexion (BUG-13) ; faux par défaut. */
    private Boolean motDePasseProvisoire;
}
