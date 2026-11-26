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
@Table(name = "masters_soutenus")
@Getter
@Setter
@NoArgsConstructor
public class MasterSoutenu extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer anneeSoutenance;
    private Integer anneePremiereInscription;

    @Column(columnDefinition = "TEXT")
    private String sujet;

    @ManyToMany
    @JoinTable(
            name = "master_soutenu_encadrants",
            joinColumns = @JoinColumn(name = "master_id"),
            inverseJoinColumns = @JoinColumn(name = "chercheur_id")
    )
    private List<Chercheur> encadrants = new ArrayList<>();

    @OneToOne
    @JoinColumn(name = "etudiant_id", unique = true)
    private Masterien etudiant;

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