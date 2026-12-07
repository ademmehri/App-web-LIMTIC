package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.model.enums.StatutChercheur;

import java.util.List;

public record ChercheurListeDto(
        Long id,
        String nom,
        String prenom,
        String grade,
        Corps corps,
        String specialite,
        String photoUrl,
        StatutChercheur statut,
        String etablissement,
        List<DomaineSimpleDto> axes,
        // Profils académiques publics (carte de /chercheurs)
        String orcid,
        String googleScholarUrl,
        String researchGateUrl,
        String linkedinUrl) {}