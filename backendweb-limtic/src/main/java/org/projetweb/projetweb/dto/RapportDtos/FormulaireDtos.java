package org.projetweb.projetweb.dto.RapportDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Formulaires propres au rapport : F2, F8, F10, F11, F16, F18 (/api/forms/{code}). */
public final class FormulaireDtos {

    private FormulaireDtos() {}

    /** POST /api/forms/{code}, PUT /api/forms/{code}/{id} : valeurs indexées par les colonnes de la rubrique. */
    public record SaisieRequest(@NotNull Integer annee, @NotNull Map<String, String> valeurs) {}

    public record ResumeRequest(@NotNull Integer annee, String historique, String thematiques, String bilan,
                                Boolean soumettre) {}

    /** GET/PUT /api/forms/F2 (ResumeForm). */
    public record Resume(int annee, String historique, String thematiques, String bilan, String etat, String motif,
                         String misAJourPar, LocalDateTime misAJourLe) {}

    public record LigneBudgetRequest(@NotBlank @Size(max = 200) String rubrique,
                                     @PositiveOrZero @Digits(integer = 12, fraction = 3) BigDecimal alloue,
                                     @PositiveOrZero @Digits(integer = 12, fraction = 3) BigDecimal engage) {}

    public record BudgetRequest(@NotNull Integer annee, @NotNull @Size(max = 100) List<@Valid LigneBudgetRequest> lignes,
                                Boolean soumettre) {}

    /** Ligne du budget avec le reliquat calculé (alloué − engagé). */
    public record LigneBudgetDto(String rubrique, BigDecimal alloue, BigDecimal engage, BigDecimal reliquat) {}

    /** GET/PUT /api/forms/F18 (BudgetForm), avec les totaux. */
    public record Budget(int annee, List<LigneBudgetDto> lignes, LocalDate arrete, BigDecimal totalAlloue,
                         BigDecimal totalEngage, BigDecimal totalReliquat, String etat, String motif,
                         String misAJourPar, LocalDateTime misAJourLe) {}

    public record FichierEnvoye(String url) {}
}
