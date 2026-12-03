package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Campagne annuelle du rapport d'activité (une par année). */
@Entity
@Table(name = "rapport_campagnes")
@Getter @Setter @NoArgsConstructor
public class Campagne {

    public enum Statut { PREPARATION, SAISIE, REVUE, CLOTUREE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private Integer annee;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Statut statut = Statut.PREPARATION;

    private LocalDate ouverture;
    private LocalDate finSaisie;
    private LocalDate finRevue;
    private LocalDate cloturePrevue;
    private LocalDate arreteBudget;
    private LocalDate cloture;

    private boolean verrouillee = false;
    private boolean relancesActives = false;

    /** Jours avant l'échéance, séparés par des virgules (ex. « 7,3,1 »). */
    @Column(length = 60)
    private String relancesJours = "7,3,1";

    private LocalDateTime reprisLe;
    private LocalDateTime dateCreation = LocalDateTime.now();
}
