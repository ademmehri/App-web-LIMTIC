package org.projetweb.projetweb.dto.AuthDtoss;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@Data
public  class InscriptionRequest {
    @NotBlank(message = "Le nom est obligatoire")
    @Size(max = 100)
    private String nom;

    @NotBlank(message = "Le prénom est obligatoire")
    @Size(max = 100)
    private String prenom;

    @NotBlank(message = "L'email est obligatoire")
    @Email(message = "Format d'email invalide")
    private String email;

    @NotBlank(message = "Le mot de passe est obligatoire")
    @Size(min = 8, message = "Le mot de passe doit contenir au moins 8 caractères")
    private String motDePasse;
    // ── NOUVEAU — optionnel à l'inscription ───────────────────────────────
    /** Domaines d'intérêt : au moins un, ils alimentent les recommandations. */
    @NotEmpty(message = "Choisissez au moins un domaine d'intérêt")
    private List<Long> domaineIds = new ArrayList<>();

    /** Solution du captcha ALTCHA (vérifiée par CaptchaService, usage unique). */
    @NotBlank(message = "La vérification anti-robot est obligatoire")
    private String captchaToken;
}
