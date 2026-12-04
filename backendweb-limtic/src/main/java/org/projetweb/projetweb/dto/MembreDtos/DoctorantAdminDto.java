package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.model.enums.StatutDoctorant;

import java.time.LocalDate;
import java.util.List;

public record DoctorantAdminDto(
        Long id,
        String nom,
        String prenom,
        /** CIN masqué (« •••• 1234 ») ; le CIN en clair : GET /api/admin/{type}/{id}/cin (journalisé). */
        String cinMasque,
        EtablissementRefDto etablissement,
        String sujetThese,
        List<MembreSimpleDto> directeurs,
        LocalDate dateInscription,
        Integer anneePremiereInscription,
        StatutDoctorant statut,
        LocalDate dateSoutenance,
        String mention,
        DomaineSimpleDto axe,
        String photoUrl) {}