package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "theses")
@Getter
@Setter
@NoArgsConstructor
public class These extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** A completer par le chercheur (obligatoire a la soumission). */
    @Size(max = 500)
    @Column(length = 500)
    private String titre;

    private Integer anneeSoutenance;
    private Integer anneePremiereInscription;

    @Column(columnDefinition = "TEXT")
    private String sujet;

    @ManyToMany
    @JoinTable(
            name = "these_encadrants",
            joinColumns = @JoinColumn(name = "these_id"),
            inverseJoinColumns = @JoinColumn(name = "chercheur_id")
    )
    private List<Chercheur> encadrants = new ArrayList<>();

    @OneToOne
    @JoinColumn(name = "doctorant_id", unique = true)
    private Doctorant doctorant;

    private LocalDate dateSoutenance;

    @Size(max = 50)
    private String mention;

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