package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Avertissement écarté par un administrateur, avec son motif. */
@Entity
@Table(name = "rapport_controles_ignores", uniqueConstraints = @UniqueConstraint(columnNames = {"annee", "controle_id"}))
@Getter @Setter @NoArgsConstructor
public class ControleIgnore {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Column(name = "controle_id", nullable = false, length = 60)
    private String controleId;

    @Column(nullable = false, length = 500)
    private String motif;

    @Column(length = 150)
    private String par;

    @Column(name = "le_date", nullable = false)
    private LocalDateTime le = LocalDateTime.now();
}
