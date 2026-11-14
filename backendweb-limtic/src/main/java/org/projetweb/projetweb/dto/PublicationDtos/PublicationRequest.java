package org.projetweb.projetweb.dto.PublicationDtos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

/**
 * DTO pour la création d'une publication (multipart/form-data).
 * Le fichier PDF est géré séparément via MultipartFile dans le contrôleur.
 */
@Data
public class PublicationRequest {

    @NotBlank(message = "Le titre est obligatoire")
    @Size(max = 255, message = "Le titre ne doit pas dépasser 255 caractères")
    private String titre;

    @Size(max = 2000, message = "Le résumé ne doit pas dépasser 2000 caractères")
    private String resume;

    @Size(max = 255, message = "Le DOI ne doit pas dépasser 255 caractères")
    private String doi;

    @Min(value = 1900, message = "L'année de publication doit être valide")
    @Max(value = 2100, message = "L'année de publication doit être valide")
    private int anneePublication;

    private List<String> motsCles = new ArrayList<>();
}