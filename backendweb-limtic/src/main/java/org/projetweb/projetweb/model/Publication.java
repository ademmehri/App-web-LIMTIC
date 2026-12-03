package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.hibernate.annotations.BatchSize;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.QuartileJournal;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.enums.TypePublication;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Publication scientifique (formulaires F7 et F9 du rapport d'activité, Partie 1 du site).
 *
 * <p>Deux statuts coexistent :
 * <ul>
 *   <li>{@code statutValidation} (hérité de {@link FormulaireBase}) : source de vérité du
 *       workflow BROUILLON -> SOUMIS -> VALIDE -> VERROUILLE, partagé avec le module rapport ;</li>
 *   <li>{@code statut} : statut historique (EN_ATTENTE / PUBLIEE / REJETEE, + BROUILLON) conservé
 *       car le frontend, IaService et ReindexationRunner s'en servent. Il est DÉRIVÉ de
 *       {@code statutValidation} à chaque écriture (voir {@link #synchroniserStatuts()}).</li>
 * </ul>
 */
@Entity
@Table(name = "publications",
        indexes = @Index(name = "idx_publication_titre_normalise", columnList = "titre_normalise"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Publication extends FormulaireBase implements FormulaireValidable {

    /** Motif attribué aux publications rejetées avant l'introduction du motif de rejet. */
    public static final String MOTIF_REJET_HISTORIQUE =
            "Rejetée avant la mise en place du motif de rejet.";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "Le titre est obligatoire")
    @Size(max = 255)
    @Column(nullable = false)
    private String titre;

    /** Titre sans accents ni ponctuation, en minuscules : détection des doublons (H-08). */
    @Size(max = 300)
    @Column(name = "titre_normalise", length = 300)
    private String titreNormalise;

    @Column(columnDefinition = "TEXT")
    private String resume;

    @Size(max = 255)
    private String doi;

    // Chemin de stockage du fichier PDF sur le serveur (remplacé par documentId en H-10)
    private String cheminFichierPdf;

    // Nom original du fichier PDF (pour le téléchargement)
    private String nomFichierPdf;

    /** H-10 : lien vers l'entité Document (module de Brahim). Non utilisé tant qu'elle n'existe pas. */
    private Long documentId;

    @Column(nullable = false)
    private int anneePublication;

    /** Statut historique, dérivé de statutValidation. Ne pas le modifier directement. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private StatutPublication statut = StatutPublication.BROUILLON;

    // Compte qui a créé/soumis la publication
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "compte_id", nullable = false)
    private Compte compte;

    // Mots-clés stockés en liste
    @ElementCollection
    @CollectionTable(name = "publication_mots_cles",
            joinColumns = @JoinColumn(name = "publication_id"))
    @Column(name = "mot_cle")
    @BatchSize(size = 50)
    @Builder.Default
    private List<String> motsCles = new ArrayList<>();

    // ─── H-01 : type et champs propres à chaque type ─────────────────────────

    /** Null pour les lignes antérieures à cette évolution (traité comme ARTICLE_JOURNAL). */
    @Enumerated(EnumType.STRING)
    @Column(name = "type_publication")
    private TypePublication typePublication;

    // ─── H-02 : venues ───────────────────────────────────────────────────────

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "journal_id")
    private Journal journal;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "conference_id")
    private Conference conference;

    // Article de journal
    @Size(max = 30) private String volume;
    @Size(max = 30) private String numero;
    @Size(max = 50) private String pages;
    private Double impactFactor;
    @Enumerated(EnumType.STRING) private QuartileJournal quartile;
    private Double snip;

    // Conférence
    @Size(max = 200) private String lieu;
    @Size(max = 100) private String pays;
    @Enumerated(EnumType.STRING) private ClasseCore coreRank;

    // Chapitre d'ouvrage
    @Size(max = 200) private String editeur;
    @Size(max = 100) private String edition;
    @Size(max = 30) private String isbn;

    // ─── H-04 : indexation (le caractère « impactée » est calculé, pas stocké) ─

    @Enumerated(EnumType.STRING)
    private Indexation indexation;

    // ─── H-03 : auteurs ordonnés ─────────────────────────────────────────────

    @OneToMany(mappedBy = "publication", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("ordre ASC")
    @BatchSize(size = 50)
    @Builder.Default
    private List<AuteurPublication> auteurs = new ArrayList<>();

    /** Premier auteur (« Nom Prénom »), dénormalisé pour le tri par auteur (H-06). */
    @Size(max = 250)
    @Column(length = 250)
    private String premierAuteur;

    // ─── H-06 : axes de recherche ────────────────────────────────────────────

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "publication_axes",
            joinColumns = @JoinColumn(name = "publication_id"),
            inverseJoinColumns = @JoinColumn(name = "domaine_id"))
    @BatchSize(size = 50)
    @Builder.Default
    private Set<Domaine> axes = new LinkedHashSet<>();

    @Column(updatable = false)
    private LocalDateTime dateCreation;

    private LocalDateTime dateDerniereModification;

    @PrePersist
    protected void onCreate() {
        initialiserSuivi();
        synchroniserStatuts();
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        synchroniserStatuts();
        dateDerniereModification = LocalDateTime.now();
    }

    // ─── Cohérence statutValidation / statut ─────────────────────────────────

    /**
     * Statut historique correspondant à l'état de validation courant.
     * Sert aussi aux réponses de l'API, car le champ {@code statut} n'est mis à jour qu'au flush.
     */
    public StatutPublication statutHistoriqueCalcule() {
        StatutValidation sv = getStatutValidation();
        if (sv == null) {
            return statut;
        }
        return switch (sv) {
            case BROUILLON -> (getMotifRejet() == null || getMotifRejet().isBlank())
                    ? StatutPublication.BROUILLON : StatutPublication.REJETEE;
            case SOUMIS -> StatutPublication.EN_ATTENTE;
            case VALIDE, VERROUILLE -> StatutPublication.PUBLIEE;
        };
    }

    /**
     * Appelé avant chaque INSERT/UPDATE. Une ligne ancienne (statutValidation NULL, créée avant
     * l'introduction du workflow) reprend son état depuis le statut historique, afin qu'une
     * publication déjà PUBLIEE ne repasse jamais en brouillon.
     */
    protected void synchroniserStatuts() {
        if (getStatutValidation() == null) {
            StatutPublication ancien = (statut == null) ? StatutPublication.BROUILLON : statut;
            setStatutValidation(switch (ancien) {
                case PUBLIEE -> StatutValidation.VALIDE;
                case EN_ATTENTE -> StatutValidation.SOUMIS;
                case BROUILLON, REJETEE -> StatutValidation.BROUILLON;
            });
            if (ancien == StatutPublication.REJETEE
                    && (getMotifRejet() == null || getMotifRejet().isBlank())) {
                setMotifRejet(MOTIF_REJET_HISTORIQUE);
            }
            return;
        }
        statut = statutHistoriqueCalcule();
    }

    // ─── FormulaireValidable (utilisé par WorkflowService) ───────────────────

    @Override
    public String libelleFormulaire() {
        return titre == null ? "" : titre;
    }

    /** Champs obligatoires à la soumission d'après le type (cahier des charges, F7 et F9). */
    @Override
    public List<String> champsManquantsFormulaire() {
        List<String> m = new ArrayList<>();
        if (titre == null || titre.isBlank()) m.add("titre");
        if (anneePublication < 1900) m.add("année de publication");
        if (auteurs.isEmpty()) m.add("auteurs");
        switch (typeEffectif()) {
            case ARTICLE_JOURNAL -> {
                if (journal == null) m.add("journal");
                if (indexation == null) m.add("indexation");
            }
            case CONF_INTERNATIONALE -> {
                if (conference == null) m.add("conférence");
                if (indexation == null) m.add("indexation");
            }
            case CONF_NATIONALE -> {
                if (conference == null) m.add("conférence");
            }
            case CHAPITRE -> {
                if (editeur == null || editeur.isBlank()) m.add("éditeur");
            }
            case RAPPORT_TECHNIQUE -> { }
        }
        return m;
    }

    /** Le créateur de la fiche ou un chercheur auteur de la publication. */
    @Override
    public boolean estProprietaireFormulaire(Chercheur chercheur) {
        if (chercheur == null || chercheur.getId() == null) return false;
        if (compte != null && chercheur.getCompte() != null && compte.getId() != null
                && compte.getId().equals(chercheur.getCompte().getId())) {
            return true;
        }
        return auteurs.stream().anyMatch(a ->
                a.getChercheur() != null && chercheur.getId().equals(a.getChercheur().getId()));
    }

    public TypePublication typeEffectif() {
        return typePublication != null ? typePublication : TypePublication.ARTICLE_JOURNAL;
    }

    public enum StatutPublication {
        BROUILLON,
        EN_ATTENTE,
        PUBLIEE,
        REJETEE
    }
}
