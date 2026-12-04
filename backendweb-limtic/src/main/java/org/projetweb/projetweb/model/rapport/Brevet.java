package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.FormulaireBase;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** F10 : brevet déposé, publié ou délivré. */
@Entity
@Table(name = "rapport_brevets")
@Getter
@Setter
@NoArgsConstructor
public class Brevet extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 500)
    private String titre;

    /** Noms séparés par des virgules. */
    @Column(length = 1000)
    private String inventeurs;

    /** INNORPI, OMPI (PCT), OEB, Autre office. */
    @Column(length = 100)
    private String office;

    @Column(length = 100)
    private String numero;

    @Column(name = "date_brevet")
    private LocalDate date;

    /** Déposé, Publié, Délivré. */
    @Column(length = 50)
    private String statut;

    @Column(updatable = false)
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    @PrePersist
    void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
    }

    @PreUpdate
    void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}
