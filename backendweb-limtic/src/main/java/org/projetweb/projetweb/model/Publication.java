package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Entity
@Table(name = "publications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Publication {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "Le titre est obligatoire")
    @Size(max = 255)
    @Column(nullable = false)
    private String titre;

    @Column(columnDefinition = "TEXT")
    private String resume;

    @Size(max = 255)
    private String doi;

    // Chemin de stockage du fichier PDF sur le serveur
    private String cheminFichierPdf;

    // Nom original du fichier PDF (pour le téléchargement)
    private String nomFichierPdf;

    @Column(nullable = false)
    private int anneePublication;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private StatutPublication statut = StatutPublication.EN_ATTENTE;

    // Compte qui a créé/soumis la publication
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "compte_id", nullable = false)
    private Compte compte;

    // Mots-clés stockés en liste
    @ElementCollection
    @CollectionTable(name = "publication_mots_cles",
            joinColumns = @JoinColumn(name = "publication_id"))
    @Column(name = "mot_cle")
    @Builder.Default
    private List<String> motsCles = new ArrayList<>();

    // ── Modèle bibliographique (BUG-10) ──────────────────────────────────────

    @Enumerated(EnumType.STRING)
    @Column(length = 40)
    private TypePublication type;

    /** Revue (article). */
    @Size(max = 255)
    private String revue;

    /** Conférence (communication). */
    @Size(max = 255)
    private String conference;

    /** Ouvrage collectif (chapitre). */
    @Size(max = 255)
    private String ouvrage;

    /** Institution (rapport technique). */
    @Size(max = 255)
    private String institution;

    @Size(max = 50)
    private String numeroRapport;

    @Size(max = 255)
    private String editeur;

    @Size(max = 30)
    private String volume;

    @Size(max = 30)
    private String numero;

    @Size(max = 30)
    private String pages;

    @Size(max = 9)
    private String issn;

    @Size(max = 17)
    private String isbn;

    @Size(max = 150)
    private String lieu;

    @Size(max = 100)
    private String pays;

    private LocalDate dateConferenceDebut;

    private LocalDate dateConferenceFin;

    /** Bases d'indexation (Scopus, Web of Science…), dans l'ordre de saisie. */
    @ElementCollection
    @CollectionTable(name = "publication_indexations",
            joinColumns = @JoinColumn(name = "publication_id"))
    @Column(name = "indexation", length = 60)
    @OrderColumn(name = "position")
    @Builder.Default
    private List<String> indexations = new ArrayList<>();

    /** Quartile SJR de la revue (Q1 à Q4). */
    @Size(max = 2)
    private String quartile;

    /** Rang CORE de la conférence (A*, A, B, C). */
    @Size(max = 2)
    private String rangCore;

    @Column(precision = 7, scale = 3)
    private BigDecimal facteurImpact;

    /** Axes de recherche de rattachement (entité « domaine »). */
    @ManyToMany
    @JoinTable(name = "publication_axes",
            joinColumns = @JoinColumn(name = "publication_id"),
            inverseJoinColumns = @JoinColumn(name = "domaine_id"))
    @Builder.Default
    private Set<Domaine> axes = new LinkedHashSet<>();

    /** Auteurs dans l'ordre de signature. */
    @OneToMany(mappedBy = "publication", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("ordre ASC")
    @Builder.Default
    private List<AuteurPublication> auteurs = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    @Builder.Default
    private Visibilite visibilite = Visibilite.PUBLIC;

    /** Motif du dernier rejet, visible par l'auteur (BUG-12) ; effacé à la resoumission. */
    @Column(columnDefinition = "TEXT")
    private String motifRejet;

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

    /** Remplace la liste des auteurs (positions recalculées dans l'ordre donné). */
    public void remplacerAuteurs(List<AuteurPublication> nouveaux) {
        auteurs.clear();
        for (int i = 0; i < nouveaux.size(); i++) {
            AuteurPublication a = nouveaux.get(i);
            a.setPublication(this);
            a.setOrdre(i);
            auteurs.add(a);
        }
    }

    public Visibilite visibiliteEffective() {
        return visibilite == null ? Visibilite.PUBLIC : visibilite;
    }

    /** Nature de la publication : détermine les champs demandés et la rubrique du rapport (F7, F8, F9). */
    public enum TypePublication {
        REVUE,
        CONFERENCE_INTERNATIONALE,
        CONFERENCE_NATIONALE,
        CHAPITRE,
        OUVRAGE,
        RAPPORT_TECHNIQUE;

        public boolean conference() {
            return this == CONFERENCE_INTERNATIONALE || this == CONFERENCE_NATIONALE;
        }
    }

    /**
     * Diffusion : PUBLIC (fiche et PDF pour tous), RESUME (fiche publique, PDF réservé aux membres connectés),
     * INTERNE (fiche et PDF pour les membres connectés), PRIVE (auteurs et administration).
     */
    public enum Visibilite {
        PUBLIC, RESUME, INTERNE, PRIVE
    }

    public enum StatutPublication {
        EN_ATTENTE,
        PUBLIEE,
        REJETEE
    }
}