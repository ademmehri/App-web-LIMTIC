package org.projetweb.projetweb.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "domaines")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Domaine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    @Column(unique = true)
    private String nom;

    @Size(max = 500)
    private String description;

    // ── I-06 : texte utilise par la classification automatique (Partie 3) ──
    @Size(max = 2000)
    @Column(length = 2000)
    private String descriptionPourClassement;

    // ── I-06 : responsables de l'axe (non serialise : evite les boucles JSON) ──
    @JsonIgnore
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "domaine_responsables",
            joinColumns = @JoinColumn(name = "domaine_id"),
            inverseJoinColumns = @JoinColumn(name = "chercheur_id")
    )
    @Builder.Default
    private List<Chercheur> responsables = new ArrayList<>();

    // ── Contenu de la page publique de l'axe (non sérialisé dans /api/domaines : listes légères) ──
    @JsonIgnore
    @Size(max = 30)
    @Column(length = 30)
    private String acronyme;

    /** Présentation détaillée, HTML nettoyé par liste blanche à l'enregistrement. */
    @JsonIgnore
    @Column(columnDefinition = "TEXT")
    private String presentation;

    @JsonIgnore
    @Column(length = 500)
    private String phraseForte;

    /** Extraits de la phrase forte mis en valeur, un par ligne. */
    @JsonIgnore
    @Column(length = 500)
    private String motsEnValeur;

    @JsonIgnore
    @Column(length = 500)
    private String imagePrincipaleUrl;

    @JsonIgnore
    @Column(length = 500)
    private String imageSecondaireUrl;

    @Column(updatable = false)
    private LocalDateTime dateCreation;

    private LocalDateTime dateDerniereModification;

    @PrePersist
    protected void onCreate() {
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}