package org.projetweb.projetweb.dto.MembreDtos;

import jakarta.validation.constraints.Size;

public record ModificationMaFicheRequest(
        @Size(max = 20) String telephone,
        @Size(max = 50) String bureau,
        @Size(max = 150) String specialite,
        String biographie,
        @Size(max = 100) String orcid,
        @Size(max = 300) String googleScholarUrl,
        @Size(max = 300) String researchGateUrl,
        @Size(max = 300) String linkedinUrl,
        @Size(max = 300) String photoUrl) {}