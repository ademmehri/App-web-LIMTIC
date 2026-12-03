package org.projetweb.projetweb.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.StatutBrevet;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** F10 — brevet d'invention (le titre est l'intitulé du brevet, les auteurs sont les inventeurs). */
@Entity
@Table(name = "brevets")
@Getter
@Setter
@NoArgsConstructor
public class Brevet extends ProductionScientifique {

    @Size(max = 100)
    private String numeroBrevet;

    /** Office ou organisme de dépôt (INNORPI, INPI, OEB...). */
    @Size(max = 200)
    private String officeDepot;

    @Size(max = 100)
    private String pays;

    private LocalDate dateDepot;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StatutBrevet statutBrevet = StatutBrevet.DEPOSE;

    @Override
    public String categorie() {
        return "brevets";
    }

    @Override
    protected List<String> champsSpecifiquesManquants() {
        List<String> m = new ArrayList<>();
        if (numeroBrevet == null || numeroBrevet.isBlank()) m.add("numéro de brevet");
        return m;
    }
}
