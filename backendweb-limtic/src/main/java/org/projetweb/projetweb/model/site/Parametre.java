package org.projetweb.projetweb.model.site;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Paramètre du site, stocké par groupe sous forme de JSON (identite, logos, contact, seo,
 * laboratoire, directeur, legal.complements…). Un groupe absent prend ses valeurs par défaut.
 */
@Entity
@Table(name = "parametres_site")
@Getter
@Setter
@NoArgsConstructor
public class Parametre {

    @Id
    @Column(length = 60)
    private String cle;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String valeur;

    private Instant modifieLe;

    @Column(length = 150)
    private String modifiePar;

    public Parametre(String cle) {
        this.cle = cle;
    }
}
