package org.projetweb.projetweb.dto.IADto;

import java.util.List;

public record ResumerResponse(
        String resume,
        String resumeCourt,      // 1 phrase
        List<String> pointsCles, // bullet points
        String conclusion,
        int nombreMots
) {}