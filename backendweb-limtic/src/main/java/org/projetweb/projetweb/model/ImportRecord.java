package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Un import de données réalisé par un administrateur. */
@Entity
@Table(name = "imports")
@Getter @Setter @NoArgsConstructor
public class ImportRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 200)
    private String fichier;

    @Column(length = 30)
    private String type;

    @Column(length = 150)
    private String auteur;

    @Column(nullable = false)
    private LocalDateTime creeLe = LocalDateTime.now();

    private int creees;
    private int rejetees;

    @Column(length = 20)
    private String statutFiches;

    private boolean annule = false;
}
