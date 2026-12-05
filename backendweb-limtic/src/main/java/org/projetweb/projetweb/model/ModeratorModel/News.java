package org.projetweb.projetweb.model.ModeratorModel;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import org.projetweb.projetweb.model.Compte;

@Entity // Indique que cette classe correspond à une table en base de données
@Table(name = "news") // Nom de la table dans la base
public class News {

    @Id // Clé primaire
    @GeneratedValue(strategy = GenerationType.IDENTITY) // Génération automatique de l'id (auto-incrément)
    private Long id;

    private String title; // Titre de l’actualité ou de l’annonce

    @Column(columnDefinition = "TEXT") // Permet de stocker un texte long
    private String content; // Contenu détaillé

    @Enumerated(EnumType.STRING) // Stocke l'enum sous forme de texte en base (ACTUALITY, ANNOUNCEMENT)
    private NewsType type; // Type de contenu : actualité ou annonce

    private boolean published = true; // Indique si le contenu est publié (visible) ou non

    /**
     * Circuit de validation (BUG-11) : une actualité proposée par un chercheur attend la validation de
     * l'administration. {@code published} reste synchronisé (vrai seulement pour PUBLIEE) pour la compatibilité.
     */
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Statut statut;

    @Column(columnDefinition = "TEXT")
    private String motifRejet;

    @ManyToOne
    @JoinColumn(name = "valide_par_id")
    @JsonIgnoreProperties({"domainesInterets", "email", "role", "actif", "authorities", "username", "enabled",
            "accountNonLocked", "accountNonExpired", "credentialsNonExpired", "motDePasseProvisoire",
            "dateCreation", "dateDerniereModification", "hibernateLazyInitializer", "handler", "password", "motDePasse"})
    private Compte validePar;

    private LocalDateTime dateValidation;

    /** Image de couverture (cartes et page de l'actualité), servie par GET /api/fichiers/{nom}. */
    @Column(length = 500)
    private String imageUrl;

    /** Texte alternatif de l'image (lecteurs d'écran). */
    @Column(length = 200)
    private String imageAlt;

    @Column(length = 200)
    private String imageLegende;

    @Column(length = 120)
    private String imageCredit;

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getImageAlt() { return imageAlt; }
    public void setImageAlt(String imageAlt) { this.imageAlt = imageAlt; }
    public String getImageLegende() { return imageLegende; }
    public void setImageLegende(String imageLegende) { this.imageLegende = imageLegende; }
    public String getImageCredit() { return imageCredit; }
    public void setImageCredit(String imageCredit) { this.imageCredit = imageCredit; }

    public enum Statut { BROUILLON, EN_ATTENTE, PUBLIEE, REJETEE }

    private LocalDateTime createdAt; // Date de création
    private LocalDateTime updatedAt; // Date de dernière modification

    @ManyToOne // Relation plusieurs News vers un seul Compte (auteur)
    @JoinColumn(name = "author_id") // Clé étrangère dans la table news
    // Seuls l'identifiant et le nom de l'auteur sont sérialisés : le compte complet exposait l'e-mail et le rôle
    // sur la liste publique, et sa collection paresseuse domainesInterets faisait échouer (500) la réponse du POST.
    @JsonIgnoreProperties({"domainesInterets", "email", "role", "actif", "authorities", "username", "enabled",
            "accountNonLocked", "accountNonExpired", "credentialsNonExpired", "motDePasseProvisoire",
            "dateCreation", "dateDerniereModification", "hibernateLazyInitializer", "handler"})
    private Compte author; // Auteur (modérateur ou admin)

    // Enum pour différencier les types de contenu
    public enum NewsType {
        ACTUALITY, // Actualité
        ANNOUNCEMENT // Annonce
    }

    public News() {
        // Constructeur vide requis par JPA
    }

    /** Actualités antérieures au circuit de validation : statut déduit de {@code published}. */
    @PostLoad
    void statutParDefaut() {
        if (statut == null) statut = published ? Statut.PUBLIEE : Statut.BROUILLON;
    }

    public Statut getStatut() {
        return statut;
    }

    /** Fixe le statut et garde {@code published} cohérent. */
    public void setStatut(Statut statut) {
        this.statut = statut;
        this.published = statut == Statut.PUBLIEE;
    }

    public String getMotifRejet() {
        return motifRejet;
    }

    public void setMotifRejet(String motifRejet) {
        this.motifRejet = motifRejet;
    }

    public Compte getValidePar() {
        return validePar;
    }

    public void setValidePar(Compte validePar) {
        this.validePar = validePar;
    }

    public LocalDateTime getDateValidation() {
        return dateValidation;
    }

    public void setDateValidation(LocalDateTime dateValidation) {
        this.dateValidation = dateValidation;
    }

    // Getters and setters

    public Long getId() {
        return id; // Retourne l'identifiant
    }

    public void setId(Long id) {
        this.id = id; // Définit l'identifiant
    }

    public String getTitle() {
        return title; // Retourne le titre
    }

    public void setTitle(String title) {
        this.title = title; // Définit le titre
    }

    public String getContent() {
        return content; // Retourne le contenu
    }

    public void setContent(String content) {
        this.content = content; // Définit le contenu
    }

    public NewsType getType() {
        return type; // Retourne le type (actualité ou annonce)
    }

    public void setType(NewsType type) {
        this.type = type; // Définit le type
    }

    public boolean isPublished() {
        return published; // Vérifie si c’est publié
    }

    public void setPublished(boolean published) {
        this.published = published; // Définit l’état de publication
    }

    public LocalDateTime getCreatedAt() {
        return createdAt; // Retourne la date de création
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt; // Définit la date de création
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt; // Retourne la date de modification
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt; // Définit la date de modification
    }

    public Compte getAuthor() {
        return author; // Retourne l’auteur
    }

    public void setAuthor(Compte author) {
        this.author = author; // Définit l’auteur
    }
}