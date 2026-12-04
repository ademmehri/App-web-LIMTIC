package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

/** Une rubrique budgétaire de F18 : crédits alloués et engagés, en dinars (3 décimales). */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LigneBudget {

    @Column(name = "rubrique", length = 200, nullable = false)
    private String rubrique;

    @Column(name = "alloue", precision = 15, scale = 3)
    private BigDecimal alloue;

    @Column(name = "engage", precision = 15, scale = 3)
    private BigDecimal engage;

    /** Reliquat calculé : alloué − engagé ; {@code null} si l'un des deux manque. */
    public BigDecimal reliquat() {
        return alloue == null || engage == null ? null : alloue.subtract(engage);
    }
}
