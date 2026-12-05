
package org.projetweb.projetweb.model.DocumentModel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.Publication;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "documents")
@Getter
@Setter
@NoArgsConstructor
public class Document {

    public enum StatutDocument {
        TELEVERSE,
        EN_TRAITEMENT,
        A_VERIFIER,
        PUBLIE,
        ECHEC,
        RETIRE
    }

    public enum VisibiliteDocument {
        PUBLIC,
        PUBLIC_RESUME_SEUL,
        INTERNE,
        PRIVE
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String titre;

    @Column(columnDefinition = "TEXT")
    private String auteurs;

    private Integer annee;

    @Column(length = 100)
    private String doi;

    @Column(columnDefinition = "TEXT")
    private String resumeFr;

    @Column(columnDefinition = "TEXT")
    private String resumeEn;

    @Column(columnDefinition = "TEXT")
    private String motsCles;

    @Column(length = 20)
    private String langue;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StatutDocument statut = StatutDocument.TELEVERSE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private VisibiliteDocument visibilite = VisibiliteDocument.PRIVE;

    @Column(name = "date_fin_embargo")
    private LocalDateTime dateFinEmbargo;
    
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "publication_id")
    private Publication publication;

    @OneToMany(mappedBy = "document", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<DocumentFichier> fichiers = new ArrayList<>();

    @OneToMany(mappedBy = "document", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("dateEtape ASC")
    private List<DocumentHistorique> historique = new ArrayList<>();

    /**
     * Compte qui a téléversé le document, fixé par le serveur au téléversement et jamais modifié ensuite.
     * Un chercheur ne gère que ses documents ; null pour les documents antérieurs (visibles de l'administration seule).
     */
    @Column(name = "deposant_id", updatable = false)
    private Long deposantId;

    @Column(nullable = false, updatable = false)
    private LocalDateTime dateCreation;

    private LocalDateTime dateModification;

    @PrePersist
    protected void onCreate() {
        dateCreation = LocalDateTime.now();
        dateModification = dateCreation;
    }

    @PreUpdate
    protected void onUpdate() {
        dateModification = LocalDateTime.now();
    }
}
