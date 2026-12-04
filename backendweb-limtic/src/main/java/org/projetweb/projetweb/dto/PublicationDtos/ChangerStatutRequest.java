package org.projetweb.projetweb.dto.PublicationDtos;

import jakarta.validation.constraints.NotNull;
import lombok.Data;
import org.projetweb.projetweb.model.Publication.StatutPublication;

/**
 * DTO pour changer le statut d'une publication (ADMIN uniquement).
 */
@Data
public class ChangerStatutRequest {

    @NotNull(message = "Le statut est obligatoire")
    private StatutPublication statut;

    /** Motif d'un rejet (obligatoire pour REJETEE), enregistré dans le journal d'audit. */
    private String motif;
}