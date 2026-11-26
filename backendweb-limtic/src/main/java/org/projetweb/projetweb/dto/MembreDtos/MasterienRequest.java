package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.enums.StatutMasterien;

import java.time.LocalDate;
import java.util.List;

public record MasterienRequest(
        @Size(max = 100) String nom,
        @Size(max = 100) String prenom,
        @Pattern(regexp = "^\\d{8}$", message = "Le CIN doit contenir exactement 8 chiffres") String cin,
        Long etablissementId,
        @Size(max = 1000) String sujetMemoire,
        List<Long> encadrantIds,
        @Size(max = 20) String promotion,
        Integer anneePremiereInscription,
        StatutMasterien statut,
        LocalDate dateSoutenance,
        @Size(max = 50) String mention,
        Long axeId,
        @Size(max = 300) String photoUrl) {

    public MasterienRequest avecEncadrants(List<Long> ids) {
        return new MasterienRequest(nom, prenom, cin, etablissementId, sujetMemoire, ids,
                promotion, anneePremiereInscription, statut, dateSoutenance,
                mention, axeId, photoUrl);
    }
}