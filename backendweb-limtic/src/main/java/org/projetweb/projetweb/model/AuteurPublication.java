package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.*;

/**
 * Auteur d'une publication, dans l'ordre de signature (BUG-10). Un auteur interne est relié à la fiche d'un
 * chercheur ou d'un doctorant du laboratoire (la publication apparaît alors sur sa page) ; un auteur externe
 * n'a que son nom et son établissement.
 */
@Entity
@Table(name = "publication_auteurs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuteurPublication {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "publication_id", nullable = false)
    private Publication publication;

    /** Position dans la liste des auteurs (0 = premier auteur). */
    @Column(nullable = false)
    private int ordre;

    @Column(nullable = false, length = 100)
    private String prenom;

    @Column(nullable = false, length = 100)
    private String nom;

    @Column(length = 200)
    private String etablissement;

    /** Membre du LIMTIC (chercheur ou doctorant), même si sa fiche n'a pas pu être retrouvée. */
    private boolean interne;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "chercheur_id")
    private Chercheur chercheur;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "doctorant_id")
    private Doctorant doctorant;

    public String nomComplet() {
        return ((prenom == null ? "" : prenom) + " " + (nom == null ? "" : nom)).trim();
    }
}
