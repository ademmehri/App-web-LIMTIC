package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.StatutDoctorant;

import java.time.LocalDate;
import java.util.List;

public record DoctorantRequest(
        @Size(max = 100) String nom,
        @Size(max = 100) String prenom,
        @Pattern(regexp = "^\\d{8}$", message = "Le CIN doit contenir exactement 8 chiffres") String cin,
        Long etablissementId,
        @Size(max = 1000) String sujetThese,
        List<Long> directeurIds,
        LocalDate dateInscription,
        Integer anneePremiereInscription,
        StatutDoctorant statut,
        LocalDate dateSoutenance,
        @Size(max = 50) String mention,
        Long axeId,
        @Size(max = 300) String photoUrl) {

    public DoctorantRequest avecDirecteurs(List<Long> ids) {
        return new DoctorantRequest(nom, prenom, cin, etablissementId, sujetThese, ids,
                dateInscription, anneePremiereInscription, statut, dateSoutenance,
                mention, axeId, photoUrl);
    }
}