package org.projetweb.projetweb.dto.DocumentDto;

public record EvaluationResponse(int nombreRequetes, double ndcgAt10Moyen, double precisionAt10Moyenne,
        boolean fuitePriveDetectee, String conclusion, String rapportMarkdown) {
}
