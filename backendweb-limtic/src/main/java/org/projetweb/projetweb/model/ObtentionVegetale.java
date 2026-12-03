package org.projetweb.projetweb.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** F11 — obtention végétale (le titre est la dénomination de la variété, les auteurs sont les obtenteurs). */
@Entity
@Table(name = "obtentions_vegetales")
@Getter
@Setter
@NoArgsConstructor
public class ObtentionVegetale extends ProductionScientifique {

    @Size(max = 200)
    private String espece;

    @Size(max = 100)
    private String numeroCertificat;

    /** Organisme délivrant le certificat d'obtention. */
    @Size(max = 200)
    private String organisme;

    @Size(max = 100)
    private String pays;

    private LocalDate dateObtention;

    @Override
    public String categorie() {
        return "obtentions-vegetales";
    }

    @Override
    protected List<String> champsSpecifiquesManquants() {
        List<String> m = new ArrayList<>();
        if (espece == null || espece.isBlank()) m.add("espèce");
        if (numeroCertificat == null || numeroCertificat.isBlank()) m.add("numéro de certificat");
        return m;
    }
}
