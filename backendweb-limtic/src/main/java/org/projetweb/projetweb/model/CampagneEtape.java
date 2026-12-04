package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Passage d'une étape à l'autre d'une campagne (historique). */
@Entity
@Table(name = "rapport_campagne_etapes")
@Getter @Setter @NoArgsConstructor
public class CampagneEtape {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer annee;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Campagne.Statut etape;

    @Column(nullable = false)
    private LocalDateTime date = LocalDateTime.now();

    @Column(length = 150)
    private String auteur;

    @Column(length = 500)
    private String motif;

    private boolean forcee = false;
}
