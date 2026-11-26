package org.projetweb.projetweb.dto.MembreDtos;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.model.enums.StatutChercheur;

import java.util.List;

public record ChercheurDetailDto(
        Long id,
        String nom,
        String prenom,
        String grade,
        Corps corps,
        String specialite,
        String bureau,
        String email,
        String telephone,
        String photoUrl,
        StatutChercheur statut,
        String etablissement,
        String biographie,
        String orcid,
        String googleScholarUrl,
        String researchGateUrl,
        String linkedinUrl,
        String motDuDirecteur,
        List<DomaineSimpleDto> axes,
        List<EncadrementDto> doctorants,
        List<EncadrementDto> masteriens) {}