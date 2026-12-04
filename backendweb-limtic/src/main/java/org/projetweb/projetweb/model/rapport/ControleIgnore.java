package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Avertissement écarté par un administrateur pour une campagne, avec son motif (id = {code}:{section}). */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ControleIgnore {

    @Column(name = "controle_id", length = 40, nullable = false)
    private String controleId;

    @Column(name = "motif", length = 500, nullable = false)
    private String motif;

    @Column(name = "par", length = 200)
    private String par;

    @Column(name = "le", nullable = false)
    private LocalDateTime le;
}
