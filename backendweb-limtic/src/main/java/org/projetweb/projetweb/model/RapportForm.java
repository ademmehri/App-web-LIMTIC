package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.StatutValidation;

import java.time.LocalDateTime;

/** Formulaire propre au rapport (F2 résumé, F18 budget) : une ligne par année et par code. */
@Entity
@Table(name = "rapport_formulaires", uniqueConstraints = @UniqueConstraint(columnNames = {"annee", "code"}))
@Getter @Setter @NoArgsConstructor
public class RapportForm {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Column(nullable = false, length = 4)
    private String code;

    /** Contenu au format JSON. */
    @Column(columnDefinition = "text")
    private String contenu;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutValidation etat = StatutValidation.BROUILLON;

    @Column(length = 500)
    private String motif;

    @Column(length = 150)
    private String misAJourPar;
    private LocalDateTime misAJourLe;

    @Column(length = 150)
    private String validePar;
    private LocalDateTime valideLe;
}
