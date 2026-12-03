package org.projetweb.projetweb.model.enums;

/**
 * H-04 : base d'indexation d'une publication. Le caractère « impactée » (rapport, II-1)
 * n'est pas stocké : il est déduit de la table configurable {@code regles_indexation}.
 */
public enum Indexation {
    WOS_JCR,
    SCOPUS,
    AUTRES,
    AUCUNE
}
