package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.model.enums.StatutMasterien;

import java.time.LocalDate;
import java.util.List;

public record MasterienAdminDto(
        Long id,
        String nom,
        String prenom,
        /** CIN masqué (« •••• 1234 ») ; le CIN en clair : GET /api/admin/{type}/{id}/cin (journalisé). */
        String cinMasque,
        EtablissementRefDto etablissement,
        String sujetMemoire,
        List<MembreSimpleDto> encadrants,
        String promotion,
        Integer anneePremiereInscription,
        StatutMasterien statut,
        LocalDate dateSoutenance,
        String mention,
        DomaineSimpleDto axe,
        String photoUrl) {}