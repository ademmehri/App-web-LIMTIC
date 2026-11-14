package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.*;

@Entity // Indique que cette classe correspond à une table dans la base de données
@Table(name = "home_content") // Nom de la table en base
public class HomeContent {

    @Id // Clé primaire
    @GeneratedValue(strategy = GenerationType.IDENTITY) // Génération automatique de l'id
    private Long id;

    @Column(unique = true) // Valeur unique (chaque section doit être unique)
    private String sectionKey; // Clé technique de la section (ex: "about", "services", "contact")

    private String sectionTitle; // Titre affiché de la section

    @Column(columnDefinition = "TEXT") // Permet de stocker un contenu long
    private String content; // Contenu de la section (texte HTML ou simple texte)

    private Integer displayOrder = 0; // Ordre d'affichage des sections sur la page d’accueil

    private boolean active = true; // Indique si la section est visible ou non

    public HomeContent() {
        // Constructeur vide requis par JPA
    }

    // Getters and setters

    public Long getId() {
        return id; // Retourne l'identifiant
    }

    public void setId(Long id) {
        this.id = id; // Définit l'identifiant
    }

    public String getSectionKey() {
        return sectionKey; // Retourne la clé de la section
    }

    public void setSectionKey(String sectionKey) {
        this.sectionKey = sectionKey; // Définit la clé (doit être unique)
    }

    public String getSectionTitle() {
        return sectionTitle; // Retourne le titre de la section
    }

    public void setSectionTitle(String sectionTitle) {
        this.sectionTitle = sectionTitle; // Définit le titre
    }

    public String getContent() {
        return content; // Retourne le contenu de la section
    }

    public void setContent(String content) {
        this.content = content; // Définit le contenu
    }

    public Integer getDisplayOrder() {
        return displayOrder; // Retourne l’ordre d’affichage
    }

    public void setDisplayOrder(Integer displayOrder) {
        this.displayOrder = displayOrder; // Définit l’ordre d’affichage
    }

    public boolean isActive() {
        return active; // Vérifie si la section est active (visible)
    }

    public void setActive(boolean active) {
        this.active = active; // Active ou désactive la section
    }
}