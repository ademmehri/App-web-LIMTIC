package org.projetweb.projetweb.dto.SiteDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.projetweb.projetweb.dto.MembreDtos.ChercheurDetailDto;

import java.util.List;

/** Format de {@code src/app/models/director.model.ts}. */
public final class DirectionDtos {

    private DirectionDtos() {}

    static final String DATE = "^\\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\\d|3[01]))?$";

    public record Chiffre(@NotBlank @Size(max = 20) String valeur, @NotBlank @Size(max = 60) String libelle) {}

    public record EtapeParcours(
            Long id,
            @NotBlank(message = "L'intitulé est obligatoire.") @Size(max = 200) String intitule,
            @Size(max = 200) String etablissement,
            @NotBlank(message = "La date de début est obligatoire.")
            @Pattern(regexp = DATE, message = "Date attendue : AAAA-MM ou AAAA-MM-JJ.") String dateDebut,
            @Pattern(regexp = DATE, message = "Date attendue : AAAA-MM ou AAAA-MM-JJ.") String dateFin,
            @Size(max = 1000) String description,
            @Size(max = 2, message = "2 chiffres au plus.") List<@Valid Chiffre> chiffres) {}

    /**
     * GET /api/laboratoire/directeur. {@code chercheur} est la fiche publique du directeur, au même
     * format que GET /api/public/directeur (le front la convertit avec {@code toResearcherProfile}).
     */
    public record Directeur(
            ChercheurDetailDto chercheur, String fonction, String titreMot, String motHtml,
            String titreCitation, String citation, String signatureUrl, String portraitUrl,
            String telephone, List<EtapeParcours> parcours) {}

    /** Partie « donnees » de PUT /api/admin/laboratoire/directeur. */
    public record MiseAJour(
            @NotBlank(message = "La fiche du directeur est obligatoire.") String chercheurSlug,
            @Size(max = 100) String fonction,
            @Size(max = 150) String titreMot,
            @Size(max = 20_000) String motHtml,
            @Size(max = 150) String titreCitation,
            @Size(max = 300, message = "300 caractères au plus.") String citation,
            @Size(max = 20) @Pattern(regexp = "^[0-9+().\\s-]*$", message = "Téléphone invalide.") String telephone,
            boolean supprimerSignature,
            boolean supprimerPortrait,
            @Size(max = 30, message = "30 étapes au plus.") List<@Valid EtapeParcours> parcours) {}

    /** Ce qui est stocké en paramètre (le mot et le téléphone restent sur la fiche Chercheur). */
    public record Complements(Long chercheurId, String fonction, String titreMot, String titreCitation,
                              String citation, String signatureUrl, String portraitUrl,
                              List<EtapeParcours> parcours) {}
}
