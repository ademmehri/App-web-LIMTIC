package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "chercheurs")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Chercheur {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;



    @NotBlank
    @Size(max = 20)
    @Column(unique = true)
    private String telephone;

    @NotBlank
    @Size(max = 200)
    private String institution;

    @OneToOne(cascade = CascadeType.ALL)
    @JoinColumn(name = "compte_id", referencedColumnName = "id")
    private Compte compte;  // ← nom/prenom accessibles via compte.getNom()

    @ManyToMany(fetch = FetchType.EAGER, cascade = CascadeType.PERSIST)
    @JoinTable(
            name = "chercheur_domaines",
            joinColumns = @JoinColumn(name = "chercheur_id"),
            inverseJoinColumns = @JoinColumn(name = "domaine_id")
    )
    private List<Domaine> domaines = new ArrayList<>();

    @Column(updatable = false)
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    @PrePersist
    protected void onCreate() {
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}