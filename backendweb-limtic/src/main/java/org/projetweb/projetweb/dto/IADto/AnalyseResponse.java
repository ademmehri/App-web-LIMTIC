package org.projetweb.projetweb.dto.IADto;

import java.util.List;

// AnalyseResponse.java
public record AnalyseResponse(
        List<String> motsCles,
        List<String> recommandations,
        String classification,
        String resume
) {}
