package org.projetweb.projetweb.dto.DemandeRoleDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.StatutDemandeRole;

import java.time.LocalDateTime;
import java.util.List;

/** Demande de rôle chercheur : dépôt, réponse de l'administration, lecture. */
public final class DemandeRoleDtos {

    private DemandeRoleDtos() {}

    public record DepotDemande(
            @NotBlank(message = "Choisissez votre grade.") String grade,
            @NotBlank(message = "Indiquez votre téléphone.") @Size(max = 20) String telephone,
            @NotBlank(message = "Indiquez votre établissement.") @Size(max = 200) String institution,
            @NotEmpty(message = "Choisissez au moins un axe de recherche.") List<Long> domaineIds,
            @Size(max = 1000, message = "Le message ne doit pas dépasser 1 000 caractères.") String message) {}

    public record Refus(@NotBlank(message = "Indiquez le motif du refus.") @Size(max = 500) String motif) {}

    public record Axe(Long id, String nom) {}

    public record Demande(
            Long id, Long compteId, String prenom, String nom, String email, String roleActuel,
            String grade, String telephone, String institution, List<Axe> axes, String message,
            StatutDemandeRole statut, String motifRefus, LocalDateTime dateDemande, LocalDateTime dateTraitement,
            String traitePar, Long chercheurId) {}
}
