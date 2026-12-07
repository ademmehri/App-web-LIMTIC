package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/** Photo de la galerie de la page publique d'un axe. */
@Entity
@Table(name = "domaine_galerie")
@Getter
@Setter
@NoArgsConstructor
public class DomaineImage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "domaine_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Domaine domaine;

    @Column(length = 500, nullable = false)
    private String url;

    @Column(length = 200, nullable = false)
    private String alt;

    @Column(length = 150)
    private String titre;

    private Integer annee;

    @Column(length = 500)
    private String legende;

    private int ordre;
}
