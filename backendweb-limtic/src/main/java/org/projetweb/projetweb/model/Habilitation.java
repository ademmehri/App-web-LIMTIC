package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.NatureHabilitation;

import java.time.LocalDateTime;

@Entity
@Table(name = "habilitations")
@Getter
@Setter
@NoArgsConstructor
public class Habilitation extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Size(max = 500)
    @Column(length = 500)
    private String titre;

    @ManyToOne
    @JoinColumn(name = "titulaire_id")
    private Chercheur titulaire;

    private Integer anneeSoutenance;

    @ManyToOne
    @JoinColumn(name = "encadreur_id")
    private Chercheur encadreur;

    @Enumerated(EnumType.STRING)
    private NatureHabilitation nature;

    @Column(updatable = false)
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    @PrePersist
    void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}