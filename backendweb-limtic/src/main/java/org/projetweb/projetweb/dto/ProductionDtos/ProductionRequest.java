package org.projetweb.projetweb.dto.ProductionDtos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.projetweb.projetweb.model.enums.StatutBrevet;

import java.time.LocalDate;
import java.util.List;

/**
 * Requête de création / modification d'un ouvrage (F8), brevet (F10) ou obtention végétale (F11).
 * Seuls les champs de la catégorie visée sont pris en compte :
 * <ul>
 *   <li>ouvrages : editeur, edition, isbn, nombrePages</li>
 *   <li>brevets : numero (n° de brevet), organisme (office de dépôt), pays, date (de dépôt), statutBrevet</li>
 *   <li>obtentions-vegetales : espece, numero (n° de certificat), organisme, pays, date (d'obtention)</li>
 * </ul>
 * PUT remplace tous les champs de la catégorie ; chercheurIds / auteursExternes absents = inchangés.
 */
@Data
public class ProductionRequest {

    @NotBlank(message = "Le titre est obligatoire")
    @Size(max = 255)
    private String titre;

    @Min(value = 1900, message = "L'année doit être valide")
    @Max(value = 2100, message = "L'année doit être valide")
    private int annee;

    /** Auteurs / inventeurs / obtenteurs membres du laboratoire (identifiants Chercheur). */
    private List<Long> chercheurIds;

    /** Auteurs externes, « Prénom Nom ». */
    private List<@Size(max = 200) String> auteursExternes;

    /** Année du rapport d'activité ; par défaut l'année du formulaire. */
    private Integer anneeReference;

    @Size(max = 200) private String editeur;
    @Size(max = 100) private String edition;
    @Size(max = 30) private String isbn;
    private Integer nombrePages;

    @Size(max = 100) private String numero;
    @Size(max = 200) private String organisme;
    @Size(max = 100) private String pays;
    private LocalDate date;
    private StatutBrevet statutBrevet;
    @Size(max = 200) private String espece;
}
