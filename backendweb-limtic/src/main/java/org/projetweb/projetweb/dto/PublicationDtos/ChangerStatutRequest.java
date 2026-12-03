package org.projetweb.projetweb.dto.PublicationDtos;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.projetweb.projetweb.model.Publication.StatutPublication;

/**
 * DTO pour changer le statut d'une publication (ADMIN uniquement).
 * Correspondance : PUBLIEE -> VALIDE, EN_ATTENTE -> SOUMIS, REJETEE -> BROUILLON + motif,
 * BROUILLON -> BROUILLON. Le motif est obligatoire pour REJETEE (voir
 * application.publications.motif-rejet-obligatoire).
 */
@Data
public class ChangerStatutRequest {

    @NotNull(message = "Le statut est obligatoire")
    private StatutPublication statut;

    @Size(max = 500, message = "Le motif ne doit pas dépasser 500 caractères")
    private String motif;
}
