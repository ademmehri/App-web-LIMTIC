package org.projetweb.projetweb.model.site;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Version de travail d'une page légale (celle de l'administration). Le site public ne lit jamais
 * cette ligne : il lit la dernière {@link PageLegaleVersion} publiée.
 */
@Entity
@Table(name = "pages_legales")
@Getter
@Setter
@NoArgsConstructor
public class PageLegale {

    @Id
    @Column(length = 40)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String introduction;

    /** Points « En bref », en JSON. */
    @Column(columnDefinition = "TEXT")
    private String enBref;

    @Column(columnDefinition = "TEXT")
    private String contenu;

    @Column(length = 20, nullable = false)
    private String statut = "BROUILLON";

    private Instant modifieLe;

    @Column(length = 150)
    private String modifiePar;
}
