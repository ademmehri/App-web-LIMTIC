package org.projetweb.projetweb.dto.MembreDtos;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.projetweb.projetweb.model.enums.StatutLigneImport;

/**
 * ligne = rang de la ligne de donnees (lignes vides et en-tete exclus).
 * motDePasseProvisoire : renseigne uniquement pour un chercheur importe, affiche une seule fois.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record LigneImportDto(int ligne, StatutLigneImport statut, String message,
                             String motDePasseProvisoire) {}