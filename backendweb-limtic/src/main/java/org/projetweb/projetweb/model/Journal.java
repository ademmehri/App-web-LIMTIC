package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.projetweb.projetweb.model.enums.QuartileJournal;

import java.time.LocalDateTime;

/** H-02 : journal réutilisable (autocomplétion) avec son classement. */
@Entity
@Table(name = "journals")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Journal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 255)
    @Column(nullable = false, unique = true)
    private String nom;

    @Size(max = 20)
    private String issn;

    @Size(max = 200)
    private String editeur;

    @Enumerated(EnumType.STRING)
    private QuartileJournal quartile;

    private Double impactFactor;

    private Double snip;

    /** Origine du classement (ex. « Scimago »). */
    @Size(max = 50)
    private String sourceClassement;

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
