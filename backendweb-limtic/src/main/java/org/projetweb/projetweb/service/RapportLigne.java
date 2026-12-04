package org.projetweb.projetweb.service;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.StatutValidation;

import java.time.LocalDateTime;

/** Ligne saisie directement dans le rapport (F8 ouvrages, F10 brevets, F11 obtentions végétales). */
@Entity
@Table(name = "rapport_lignes")
@Getter @Setter @NoArgsConstructor
public class RapportLigne {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Column(nullable = false, length = 4)
    private String code;

    /** Valeurs des champs, au format JSON. */
    @Column(columnDefinition = "text")
    private String valeurs;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutValidation etat = StatutValidation.BROUILLON;

    @Column(length = 500)
    private String motif;

    @Column(length = 150)
    private String creePar;
    private LocalDateTime creeLe = LocalDateTime.now();
    private LocalDateTime soumisLe;

    @Column(length = 150)
    private String validePar;
    private LocalDateTime valideLe;
}
