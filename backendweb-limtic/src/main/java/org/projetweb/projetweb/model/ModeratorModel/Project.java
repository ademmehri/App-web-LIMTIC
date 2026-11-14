package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity // Indique que cette classe est une entité JPA (table dans la base de données)
@Table(name = "projects") // Nom de la table dans la base
public class Project {

    @Id // Clé primaire
    @GeneratedValue(strategy = GenerationType.IDENTITY) // Génération automatique de l'id (auto-incrément)
    private Long id;

    private String title; // Titre du projet

    @Column(columnDefinition = "TEXT") // Permet de stocker un texte long (description détaillée)
    private String description; // Description du projet

    private LocalDate startDate; // Date de début du projet
    private LocalDate endDate; // Date de fin du projet

    private boolean featured; // Indique si le projet est mis en avant (important pour le modérateur)

    private String imageUrl; // URL de l'image associée au projet

    private String technologies; // Technologies utilisées (ex: Spring Boot, Angular, etc.)

    private String projectUrl; // Lien vers le projet (GitHub, site web, etc.)

    public Project() {
        // Constructeur vide requis par JPA
    }

    // Getters and setters

    public Long getId() {
        return id; // Retourne l'identifiant du projet
    }

    public void setId(Long id) {
        this.id = id; // Définit l'identifiant du projet
    }

    public String getTitle() {
        return title; // Retourne le titre
    }

    public void setTitle(String title) {
        this.title = title; // Définit le titre
    }

    public String getDescription() {
        return description; // Retourne la description
    }

    public void setDescription(String description) {
        this.description = description; // Définit la description
    }

    public LocalDate getStartDate() {
        return startDate; // Retourne la date de début
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate; // Définit la date de début
    }

    public LocalDate getEndDate() {
        return endDate; // Retourne la date de fin
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate; // Définit la date de fin
    }

    public boolean isFeatured() {
        return featured; // Vérifie si le projet est mis en avant
    }

    public void setFeatured(boolean featured) {
        this.featured = featured; // Définit si le projet est mis en avant
    }

    public String getImageUrl() {
        return imageUrl; // Retourne l'URL de l'image
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl; // Définit l'URL de l'image
    }

    public String getTechnologies() {
        return technologies; // Retourne les technologies utilisées
    }

    public void setTechnologies(String technologies) {
        this.technologies = technologies; // Définit les technologies utilisées
    }

    public String getProjectUrl() {
        return projectUrl; // Retourne le lien du projet
    }

    public void setProjectUrl(String projectUrl) {
        this.projectUrl = projectUrl; // Définit le lien du projet
    }
}