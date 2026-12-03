package org.projetweb.projetweb.dto.PublicationDtos;

import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Un auteur dans une requête de création/modification (H-03).
 * Renseigner EXACTEMENT UNE option : chercheurId, doctorantId, cadreId, ou nomExterne (+ prenomExterne).
 * L'ordre des auteurs est celui de la liste.
 */
@Data
public class AuteurRequest {

    private Long chercheurId;
    private Long doctorantId;
    private Long cadreId;

    @Size(max = 100)
    private String nomExterne;

    @Size(max = 100)
    private String prenomExterne;
}
