package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Responsable d'une rubrique (F1 à F18) pour une campagne, et marquage « Néant ». */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class RubriqueCampagne {

    @Column(name = "code", length = 4, nullable = false)
    private String code;

    /** Nom affiché du responsable ; {@code null} : aucun responsable. */
    @Column(name = "responsable_nom", length = 200)
    private String responsableNom;

    /** Adresse publique de la fiche chercheur ({nom-prenom}-{id}), si le responsable en a une. */
    @Column(name = "responsable_slug", length = 200)
    private String responsableSlug;

    @Column(name = "neant", nullable = false)
    private boolean neant;

    @Column(name = "motif_neant", length = 500)
    private String motifNeant;
}
