package org.projetweb.projetweb.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Entity
@Table(name = "cadres_equivalents")
@Getter
@Setter
@NoArgsConstructor
public class CadreEquivalent extends PersonneRapport {

    @NotBlank
    @Size(max = 100)
    private String grade; // ex. post-doc, assistant contractuel

    private LocalDate dateEntree;
    private LocalDate dateSortie;
}