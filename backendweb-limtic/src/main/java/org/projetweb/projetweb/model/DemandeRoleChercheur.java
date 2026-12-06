package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import org.projetweb.projetweb.model.enums.StatutDemandeRole;

import java.time.LocalDateTime;

/**
 * Demande d'un compte « Utilisateur » qui se déclare membre du LIMTIC. L'administration l'accepte
 * (rôle Chercheur + fiche chercheur en brouillon) ou la refuse avec un motif. Une seule demande en attente
 * par compte ; l'historique est conservé.
 */
@Entity
@Table(name = "demandes_role_chercheur", indexes = @Index(name = "idx_demande_role_statut", columnList = "statut"))
@Getter
@Setter
@NoArgsConstructor
public class DemandeRoleChercheur {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Supprimer le compte supprime ses demandes. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "compte_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Compte compte;

    /** Code du grade : PR, MC, MT, MA, TE, AS. */
    @Column(nullable = false, length = 10)
    private String grade;

    @Column(nullable = false, length = 20)
    private String telephone;

    @Column(nullable = false, length = 200)
    private String institution;

    /** Identifiants des axes demandés, séparés par des virgules (un axe supprimé est ignoré à la lecture). */
    @Column(name = "domaine_ids", nullable = false, length = 200)
    private String domaineIds;

    @Column(length = 1000)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutDemandeRole statut = StatutDemandeRole.EN_ATTENTE;

    @Column(length = 500)
    private String motifRefus;

    @Column(nullable = false, updatable = false)
    private LocalDateTime dateDemande;

    private LocalDateTime dateTraitement;

    @Column(length = 150)
    private String traitePar;

    /** Fiche chercheur créée ou reliée à l'acceptation. */
    private Long chercheurId;

    @PrePersist
    void avantCreation() {
        if (dateDemande == null) dateDemande = LocalDateTime.now();
    }
}
