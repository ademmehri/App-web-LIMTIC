package org.projetweb.projetweb.dto.SiteDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.util.List;

/** Format de {@code src/app/models/legal.model.ts}. */
public final class PageLegaleDtos {

    private PageLegaleDtos() {}

    public record PointEnBref(
            @NotBlank @Pattern(regexp = "ban|shield|eyeOff|trash|lock|user|building|file|globe|info|mail|check",
                    message = "Pictogramme inconnu.") String icone,
            @NotBlank(message = "Le texte du point est obligatoire.") @Size(max = 300) String texte) {}

    /** Entrée de l'historique ; date en ISO 8601 avec le décalage de Tunis. */
    public record Version(String date, String resume, String auteur) {}

    public record Page(String code, String titre, String introduction, List<PointEnBref> enBref,
                       String contenu, String statut, String dateMiseAJour, List<Version> versions) {}

    public record Durees(@Size(max = 200) String comptes, @Size(max = 200) String membres,
                         @Size(max = 200) String journal) {}

    public record Complements(@Size(max = 300) String hebergeur, @Size(max = 200) String declarationInpdp,
                              @Valid Durees durees) {

        public static Complements vides() {
            return new Complements(null, null, new Durees(null, null, null));
        }
    }

    /** Réponse de GET /api/pages-legales/{code} et de GET /api/admin/pages-legales/{code}. */
    public record Bundle(Page page, Complements complements) {}

    /** Corps de PUT /api/admin/pages-legales/{code}. */
    public record MiseAJour(
            @Size(max = 2000) String introduction,
            @Size(max = 8, message = "8 points « En bref » au plus.") List<@Valid PointEnBref> enBref,
            @Size(max = 200_000) String contenu,
            @NotNull(message = "Le statut est obligatoire.") @Pattern(regexp = "BROUILLON|PUBLIEE",
                    message = "Statut attendu : BROUILLON ou PUBLIEE.") String statut,
            @Size(max = 300) String resume) {}
}
