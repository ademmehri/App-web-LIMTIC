package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Responsable et marquage « Néant » d'une rubrique F1–F18 pour une campagne. */
@Entity
@Table(name = "rapport_campagne_rubriques",
        uniqueConstraints = @UniqueConstraint(columnNames = {"annee", "code"}))
@Getter @Setter @NoArgsConstructor
public class CampagneRubrique {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Column(nullable = false, length = 4)
    private String code;

    private boolean neant = false;

    @Column(length = 150)
    private String responsableNom;

    @Column(length = 150)
    private String responsableSlug;

    public CampagneRubrique(Integer annee, String code) {
        this.annee = annee;
        this.code = code;
    }
}
