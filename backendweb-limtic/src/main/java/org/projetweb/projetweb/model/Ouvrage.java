package org.projetweb.projetweb.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;

/** F8 — ouvrage scientifique. */
@Entity
@Table(name = "ouvrages")
@Getter
@Setter
@NoArgsConstructor
public class Ouvrage extends ProductionScientifique {

    @Size(max = 200)
    private String editeur;

    @Size(max = 100)
    private String edition;

    @Size(max = 30)
    private String isbn;

    private Integer nombrePages;

    @Override
    public String categorie() {
        return "ouvrages";
    }

    @Override
    protected List<String> champsSpecifiquesManquants() {
        List<String> m = new ArrayList<>();
        if (editeur == null || editeur.isBlank()) m.add("éditeur");
        return m;
    }
}
