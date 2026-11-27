package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.model.enums.StatutMasterien;

import java.time.LocalDate;
import java.util.List;

public record MasterienPublicDto(
        Long id,
        String nom,
        String prenom,
        String photoUrl,
        String sujetMemoire,
        List<MembreSimpleDto> encadrants,
        String promotion,
        StatutMasterien statut,
        LocalDate dateSoutenance,
        String mention,
        DomaineSimpleDto axe) {}