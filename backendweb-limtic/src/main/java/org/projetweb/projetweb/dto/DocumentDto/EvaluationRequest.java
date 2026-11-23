package org.projetweb.projetweb.dto.DocumentDto;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import java.util.Map;

public record EvaluationRequest(@NotEmpty List<Cas> requetes) {
    public record Cas(String requete, Map<Long, Integer> pertinences) {
    }
}
