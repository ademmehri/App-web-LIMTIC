package org.projetweb.projetweb.dto.IADto;

import java.util.List;

public record ResumerResponse(
        String resume,
        String resumeCourt,      // 1 phrase
        List<String> pointsCles, // bullet points
        String conclusion,
        int nombreMots,
        List<String> motsCles,   // mots-clés de l'auteur, quand l'article en donne
        boolean resumeAuteur     // vrai : résumé repris tel quel de l'article, pas rédigé par l'IA
) {}