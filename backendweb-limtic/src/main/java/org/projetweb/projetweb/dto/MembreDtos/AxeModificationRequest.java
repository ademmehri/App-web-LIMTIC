package org.projetweb.projetweb.dto.MembreDtos;

import java.util.List;

/**
 * PUT /api/admin/axes/{id}, partie « donnees » du multipart. Responsables et membres sont des slugs
 * de chercheurs ({@code prenom-nom-12}) ; une photo de galerie sans {@code id} est nouvelle et prend
 * le fichier « galerie » suivant, dans l'ordre d'envoi.
 */
public record AxeModificationRequest(
        String nom,
        String acronyme,
        String description,
        String presentation,
        AxeDetailDto.PhraseForte phraseForte,
        List<String> responsables,
        List<String> membres,
        List<SousTheme> sousThemes,
        List<Image> galerie,
        boolean supprimerImagePrincipale,
        boolean supprimerImageSecondaire) {

    public record SousTheme(String slug, String intitule, String description, List<String> motsCles) {}

    public record Image(Long id, String titre, Integer annee, String legende, String alt) {}
}
