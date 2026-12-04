package org.projetweb.projetweb.dto.SiteDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.util.List;

/** Formats de {@code src/app/models/site-settings.model.ts} et de {@code ContactSettings}. */
public final class ParametresDtos {

    private ParametresDtos() {}

    /** Adresse web absolue en https (ou http), sans espace. */
    static final String URL = "^https?://[^\\s<>\"']{1,490}$";
    static final String TEL = "^[0-9+().\\s-]*$";

    public record Identite(
            @NotBlank(message = "Le nom est obligatoire.") @Size(max = 250) String nom,
            @NotBlank(message = "L'acronyme est obligatoire.") @Size(max = 30) String acronyme,
            @Size(max = 200) String etablissement,
            @Size(max = 200) String universite,
            @Size(max = 2000) String presentation,
            /** Code de la structure (ex. « LR99ES01 »), page de garde du rapport (F1). Absent : inchangé. */
            @Size(max = 30) String code) {}

    public record Logos(String clair, String sombre, String favicon) {}

    public record Seo(
            @Size(max = 120) String titre,
            @Size(max = 320) String description,
            @Size(max = 20, message = "20 mots-clés au plus.") List<@Size(max = 60) String> motsCles,
            String image) {}

    public record Coordonnees(
            @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
            @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng) {}

    public record Reseaux(
            @Pattern(regexp = URL, message = "Adresse web invalide.") String linkedin,
            @Pattern(regexp = URL, message = "Adresse web invalide.") String facebook,
            @Pattern(regexp = URL, message = "Adresse web invalide.") String x,
            @Pattern(regexp = URL, message = "Adresse web invalide.") String youtube,
            @Pattern(regexp = URL, message = "Adresse web invalide.") String researchgate,
            @Pattern(regexp = URL, message = "Adresse web invalide.") String scholar,
            @Pattern(regexp = URL, message = "Adresse web invalide.") String github) {

        public static Reseaux vides() {
            return new Reseaux(null, null, null, null, null, null, null);
        }
    }

    /** GET /api/parametres/contact (et groupe « contact » de GET /api/parametres). */
    public record Contact(
            String email, String telephone, String fax, String adresse, String codePostal,
            String ville, String pays, String horaires, Coordonnees coordonnees,
            Reseaux reseaux, List<String> reseauxMasques) {

        public static Contact vide() {
            return new Contact(null, null, null, null, null, null, null, null, null, Reseaux.vides(), List.of());
        }
    }

    /** PUT /api/admin/parametres/contact : même format, plus la durée de conservation des messages. */
    public record ContactRequest(
            @Email(message = "Adresse e-mail invalide.") @Size(max = 150) String email,
            @Size(max = 30) @Pattern(regexp = TEL, message = "Téléphone invalide.") String telephone,
            @Size(max = 30) @Pattern(regexp = TEL, message = "Fax invalide.") String fax,
            @Size(max = 300) String adresse,
            @Size(max = 15) String codePostal,
            @Size(max = 100) String ville,
            @Size(max = 100) String pays,
            @Size(max = 300) String horaires,
            @Valid Coordonnees coordonnees,
            @Valid Reseaux reseaux,
            @Size(max = 7) List<String> reseauxMasques,
            @Min(value = 1, message = "1 mois au moins.") @Max(value = 120, message = "120 mois au plus.")
            Integer conservationMessagesMois) {}

    /** PUT /api/admin/parametres/reseaux : seulement les réseaux et ceux qui sont masqués. */
    public record ReseauxRequest(@Valid Reseaux reseaux, @Size(max = 7) List<String> reseauxMasques) {}

    /** GET /api/parametres (public). */
    public record SiteParametres(Identite identite, Logos logos, Contact contact, Seo seo,
                                 int conservationMessagesMois) {}

    /** Réponse d'un envoi de fichier. */
    public record FichierEnvoye(String url) {}
}
