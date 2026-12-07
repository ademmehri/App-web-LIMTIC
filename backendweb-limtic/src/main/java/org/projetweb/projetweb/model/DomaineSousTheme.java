package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/** Sous-thème affiché sur la page publique d'un axe. */
@Entity
@Table(name = "domaine_sous_themes")
@Getter
@Setter
@NoArgsConstructor
public class DomaineSousTheme {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "domaine_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Domaine domaine;

    @Column(length = 160, nullable = false)
    private String slug;

    @Column(length = 150, nullable = false)
    private String intitule;

    @Column(length = 1000)
    private String description;

    /** Mots-clés, un par ligne. */
    @Column(length = 500)
    private String motsCles;

    private int ordre;
}
