package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.FormulaireBase;

import java.time.LocalDateTime;

/**
 * Ligne du rapport pour une donnée du site qui n'a pas son propre cycle de validation : identité (F1),
 * publications (F7, F9), événements (F15), conventions (F16), projets (F17). Une ligne par année et par
 * élément : le cycle BROUILLON → SOUMIS → VALIDE → VERROUILLE est celui de {@link FormulaireBase}
 * (catégorie {@code lignes-rapport} du WorkflowService).
 */
@Entity
@Table(name = "rapport_lignes",
        uniqueConstraints = @UniqueConstraint(columnNames = {"annee_reference", "section", "ref_id"}))
@Getter
@Setter
@NoArgsConstructor
public class LigneRapport extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Rubrique : F1, F7, F9, F15, F16 ou F17. */
    @Column(nullable = false, length = 4)
    private String section;

    /** Identifiant de l'élément source (publication, événement…) ; 0 pour l'identité (F1). */
    @Column(nullable = false)
    private Long refId;

    @Column(updatable = false)
    private LocalDateTime dateCreation;

    public LigneRapport(int annee, String section, Long refId, String creePar) {
        this.section = section;
        this.refId = refId;
        setAnneeReference(annee);
        setCreePar(creePar);
    }

    @PrePersist
    void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
    }
}
