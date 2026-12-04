package org.projetweb.projetweb.dto.SiteDtos;

/**
 * GET /api/public/stats. Mêmes noms que {@code KeyFigures} côté front. Un champ {@code null}
 * signifie « donnée non disponible » : le front masque la carte, aucun chiffre n'est inventé.
 */
public record StatistiquesPubliquesDto(
        Long chercheurs,
        Long doctorants,
        Long publications,
        Long projets,
        Long thesesSoutenues,
        Long axes,
        Long paysPartenaires) {}
