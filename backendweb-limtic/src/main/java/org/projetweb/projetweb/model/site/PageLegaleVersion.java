package org.projetweb.projetweb.model.site;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Version publiée d'une page légale (historique complet, jamais modifié). */
@Entity
@Table(name = "pages_legales_versions", indexes = @Index(columnList = "code, publieeLe"))
@Getter
@Setter
@NoArgsConstructor
public class PageLegaleVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 40, nullable = false)
    private String code;

    @Column(nullable = false)
    private Instant publieeLe;

    @Column(length = 300, nullable = false)
    private String resume;

    @Column(length = 150)
    private String auteur;

    @Column(columnDefinition = "TEXT")
    private String introduction;

    @Column(columnDefinition = "TEXT")
    private String enBref;

    @Column(columnDefinition = "TEXT")
    private String contenu;
}
