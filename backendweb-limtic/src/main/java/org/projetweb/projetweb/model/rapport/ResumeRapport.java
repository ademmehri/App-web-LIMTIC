package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.FormulaireBase;

import java.time.LocalDateTime;

/** F2 : résumé de l'année, trois paragraphes de 500 caractères au plus. Un résumé par année. */
@Entity
@Table(name = "rapport_resumes", uniqueConstraints = @UniqueConstraint(columnNames = "annee_reference"))
@Getter
@Setter
@NoArgsConstructor
public class ResumeRapport extends FormulaireBase {

    public static final int LONGUEUR_MAX = 500;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = LONGUEUR_MAX)
    private String historique;

    @Column(length = LONGUEUR_MAX)
    private String thematiques;

    @Column(length = LONGUEUR_MAX)
    private String bilan;

    @Column(length = 200)
    private String misAJourPar;

    @Column(updatable = false)
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    @PrePersist
    void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
        dateDerniereModification = dateCreation;
    }

    @PreUpdate
    void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}
