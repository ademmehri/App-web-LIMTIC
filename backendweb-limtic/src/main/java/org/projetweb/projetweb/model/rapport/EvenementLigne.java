package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Historique d'une ligne du rapport (création, modification, soumission, retrait, validation, rejet,
 * verrouillage). Sert aussi au calcul de l'activité par semaine et de l'ancienneté des soumissions.
 */
@Entity
@Table(name = "rapport_evenements_lignes",
        indexes = {@Index(columnList = "categorie,ref_id"), @Index(columnList = "annee")})
@Getter
@Setter
@NoArgsConstructor
public class EvenementLigne {

    /** BROUILLON : retrait d'une ligne soumise par son auteur. */
    public enum Type { CREE, MODIFIE, SOUMIS, BROUILLON, VALIDE, REJETE, VERROUILLE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Catégorie du WorkflowService (doctorants, ouvrages, lignes-rapport…). */
    @Column(nullable = false, length = 40)
    private String categorie;

    @Column(nullable = false)
    private Long refId;

    private Integer annee;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Type type;

    @Column(name = "date_evenement", nullable = false)
    private LocalDateTime date;

    /** Nom affiché de l'auteur (« Prénom Nom »), sinon son adresse. */
    @Column(length = 200)
    private String auteur;

    @Column(length = 150)
    private String auteurEmail;

    @Column(length = 500)
    private String motif;

    public EvenementLigne(String categorie, Long refId, Integer annee, Type type, String auteur,
                          String auteurEmail, String motif) {
        this.categorie = categorie;
        this.refId = refId;
        this.annee = annee;
        this.type = type;
        this.auteur = auteur;
        this.auteurEmail = auteurEmail;
        this.motif = motif;
        this.date = LocalDateTime.now();
    }
}
