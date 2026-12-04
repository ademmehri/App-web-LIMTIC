package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.FormulaireBase;

import java.time.LocalDateTime;

/** F8 : ouvrage publié par des membres du laboratoire. */
@Entity
@Table(name = "rapport_ouvrages")
@Getter
@Setter
@NoArgsConstructor
public class Ouvrage extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 500)
    private String titre;

    /** Noms séparés par des virgules. */
    @Column(length = 1000)
    private String auteurs;

    @Column(length = 250)
    private String editeur;

    @Column(length = 100)
    private String edition;

    /** Année d'édition. */
    private Integer annee;

    @Column(length = 30)
    private String isbn;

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
