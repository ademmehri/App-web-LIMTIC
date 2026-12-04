package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.FormulaireBase;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** F11 : certificat d'obtention végétale. */
@Entity
@Table(name = "rapport_obtentions_vegetales")
@Getter
@Setter
@NoArgsConstructor
public class ObtentionVegetale extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 250)
    private String denomination;

    @Column(length = 250)
    private String espece;

    /** Noms séparés par des virgules. */
    @Column(length = 1000)
    private String obtenteurs;

    @Column(length = 100)
    private String numero;

    @Column(name = "date_obtention")
    private LocalDate date;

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
