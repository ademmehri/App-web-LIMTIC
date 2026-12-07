package org.projetweb.projetweb.dto.MembreDtos;

import java.util.List;

/**
 * Axe public. Dans la liste, seuls l'acronyme et les images accompagnent l'essentiel :
 * présentation, phrase forte, sous-thèmes et galerie sont réservés au détail (null ou vides).
 */
public record AxeDetailDto(
        Long id,
        String nom,
        String description,
        List<MembreSimpleDto> responsables,
        List<MembreSimpleDto> membres,
        String acronyme,
        String imagePrincipaleUrl,
        String imageSecondaireUrl,
        String presentation,
        PhraseForte phraseForte,
        List<SousTheme> sousThemes,
        List<Image> galerie) {

    public record PhraseForte(String texte, List<String> motsEnValeur) {}

    public record SousTheme(Long id, String slug, String intitule, String description, List<String> motsCles, int ordre) {}

    public record Image(Long id, String url, String alt, String titre, Integer annee, String legende, int ordre) {}
}
