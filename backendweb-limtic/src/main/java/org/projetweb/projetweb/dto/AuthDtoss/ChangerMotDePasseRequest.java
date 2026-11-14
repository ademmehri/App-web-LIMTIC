package org.projetweb.projetweb.dto.AuthDtoss;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public  class ChangerMotDePasseRequest {
    @NotBlank
    private String ancienMotDePasse;

    @NotBlank
    @Size(min = 8, message = "Le nouveau mot de passe doit contenir au moins 8 caractères")
    private String nouveauMotDePasse;
}
