package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Une génération du rapport (provisoire ou finale), qui regroupe des fichiers. */
@Entity
@Table(name = "rapport_versions")
@Getter @Setter @NoArgsConstructor
public class RapportVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Column(nullable = false)
    private Integer numero;

    /** PROVISOIRE ou FINALE. */
    @Column(nullable = false, length = 12)
    private String nature = "PROVISOIRE";

    private boolean avecCin = false;
    private boolean archivee = false;

    @Column(length = 150)
    private String auteur;

    @Column(nullable = false)
    private LocalDateTime date = LocalDateTime.now();
}
