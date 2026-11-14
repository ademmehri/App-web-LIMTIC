package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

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

    public enum StatutPublication {
        EN_ATTENTE,
        PUBLIEE,
        REJETEE
    }
}