package org.projetweb.projetweb.dto.ProductionDtos;

import lombok.Builder;
import lombok.Data;
import org.projetweb.projetweb.model.enums.StatutBrevet;
import org.projetweb.projetweb.model.enums.StatutValidation;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Réponse commune aux ouvrages, brevets et obtentions végétales (les champs non pertinents sont null). */
@Data
@Builder
public class ProductionResponse {
    private String categorie;
    private Long id;
    private String titre;
    private int annee;
    private List<ChercheurRefDto> chercheurs;
    private List<String> auteursExternes;

    // Ouvrage
    private String editeur;
    private String edition;
    private String isbn;
    private Integer nombrePages;

    // Brevet / obtention végétale
    private String numero;
    private String organisme;
    private String pays;
    private LocalDate date;
    private StatutBrevet statutBrevet;
    private String espece;

    // Suivi (workflow commun)
    private StatutValidation statutValidation;
    private String motifRejet;
    private Integer anneeReference;
    private String creePar;
    private String validePar;
    private LocalDateTime valideLe;
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;
}
