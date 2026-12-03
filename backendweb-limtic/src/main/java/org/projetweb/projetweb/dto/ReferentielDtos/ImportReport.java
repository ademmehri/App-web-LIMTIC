package org.projetweb.projetweb.dto.ReferentielDtos;

import java.util.List;

/** Compte rendu d'un import CSV, ligne par ligne (les erreurs sont plafonnées à 200 messages). */
public record ImportReport(int lignes, int crees, int misAJour, int ignorees, List<String> messages) {
}
