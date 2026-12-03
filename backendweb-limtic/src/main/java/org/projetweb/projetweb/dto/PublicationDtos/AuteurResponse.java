package org.projetweb.projetweb.dto.PublicationDtos;

import lombok.Builder;
import lombok.Data;

/**
 * Auteur d'une publication dans une réponse. Jamais de donnée personnelle sensible (CIN, e-mail...).
 * {@code typeAuteur} : CHERCHEUR, DOCTORANT, CADRE ou EXTERNE ; {@code membreId} est l'identifiant
 * de la fiche correspondante (null pour un externe), à utiliser pour lier vers la page du membre.
 */
@Data
@Builder
public class AuteurResponse {
    private int ordre;
    private String typeAuteur;
    private Long membreId;
    private boolean interne;
    private String nom;
    private String prenom;
    private String nomComplet;
}
