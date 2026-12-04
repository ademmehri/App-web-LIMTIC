package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Une génération du rapport d'une année (v1, v2…) : provisoire ou finale, avec ou sans CIN. */
@Entity
@Table(name = "rapport_versions", uniqueConstraints = @UniqueConstraint(columnNames = {"annee", "numero"}))
@Getter
@Setter
@NoArgsConstructor
public class RapportVersion {

    public enum Nature { PROVISOIRE, FINALE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Column(nullable = false)
    private Integer numero;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Nature nature;

    private boolean avecCin;

    @Column(name = "date_version", nullable = false)
    private LocalDateTime date;

    @Column(length = 200)
    private String auteur;

    @Column(length = 150)
    private String auteurEmail;

    /** Version archivée (masquée par défaut) ; une version finale ne s'archive pas. */
    private boolean archivee;
}
