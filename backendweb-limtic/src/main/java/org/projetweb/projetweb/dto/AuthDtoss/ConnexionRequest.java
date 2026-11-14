package org.projetweb.projetweb.dto.AuthDtoss;

// pour Connexion

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public  class ConnexionRequest {
    @NotBlank
    @Email
    private String email;

    @NotBlank
    private String motDePasse;
}
