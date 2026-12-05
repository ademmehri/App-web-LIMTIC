
package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.*;
import org.projetweb.projetweb.model.enums.StatutValidation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    private LocalDate startDate;

    private LocalDate endDate;

    private boolean featured;

    private String imageUrl;

    private String technologies;

    private String projectUrl;

    // Nouveaux champs F17
    private String coordinator;

    @Column(name = "project_type")
    private String type;

    private String funder;

    private String researchAxis;

    /** Compte qui a créé le projet (contrôle de propriété, Y-5). Null pour les projets antérieurs. */
    @Column(name = "auteur_id")
    private Long auteurId;

    // ── Modèle complet (BUG-21) ──────────────────────────────────────────────
    @Column(length = 40)
    private String acronyme;

    /** Programme ou appel (PRIMA, PRF, Horizon Europe…). */
    @Column(length = 120)
    private String programme;

    @Column(length = 80)
    private String referenceConvention;

    /** Budget total en dinars (TND). */
    @Column(precision = 14, scale = 3)
    private BigDecimal budget;

    /** Fiche du chercheur coordinateur (le nom est recopié dans {@code coordinator}). */
    @Column(name = "coordinateur_chercheur_id")
    private Long coordinateurId;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "project_partenaires", joinColumns = @JoinColumn(name = "project_id"))
    @OrderColumn(name = "position")
    private List<ProjetPartenaire> partenaires = new ArrayList<>();

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "project_membres", joinColumns = @JoinColumn(name = "project_id"))
    @OrderColumn(name = "position")
    private List<ProjetMembre> membres = new ArrayList<>();

    /**
     * Validation par l'administration : un projet créé ou modifié par un chercheur est SOUMIS, rejeté il repasse
     * en BROUILLON (avec un motif), validé il est VALIDE. Null pour les projets antérieurs : ils restent publiés.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "statut_validation", length = 20)
    private StatutValidation statutValidation;

    @Column(name = "motif_rejet", length = 500)
    private String motifRejet;

    /** Le compte connecté peut modifier ce projet (renseigné pour l'espace membres, absent en public). */
    @Transient
    private Boolean modifiable;

    public Project() {
    }

    /** Visible sur le site public, l'accueil, les statistiques et le rapport. */
    public boolean estPublie() {
        return statutValidation == null || statutValidation == StatutValidation.VALIDE
                || statutValidation == StatutValidation.VERROUILLE;
    }

    public StatutValidation getStatutValidation() { return statutValidation; }
    public void setStatutValidation(StatutValidation statutValidation) { this.statutValidation = statutValidation; }
    public String getMotifRejet() { return motifRejet; }
    public void setMotifRejet(String motifRejet) { this.motifRejet = motifRejet; }
    public Boolean getModifiable() { return modifiable; }
    public void setModifiable(Boolean modifiable) { this.modifiable = modifiable; }

    // Getters and setters

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public boolean isFeatured() {
        return featured;
    }

    public void setFeatured(boolean featured) {
        this.featured = featured;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public String getTechnologies() {
        return technologies;
    }

    public void setTechnologies(String technologies) {
        this.technologies = technologies;
    }

    public String getProjectUrl() {
        return projectUrl;
    }

    public void setProjectUrl(String projectUrl) {
        this.projectUrl = projectUrl;
    }

    public String getCoordinator() {
        return coordinator;
    }

    public void setCoordinator(String coordinator) {
        this.coordinator = coordinator;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getFunder() {
        return funder;
    }

    public void setFunder(String funder) {
        this.funder = funder;
    }

    public String getResearchAxis() {
        return researchAxis;
    }

    public void setResearchAxis(String researchAxis) {
        this.researchAxis = researchAxis;
    }

    public Long getAuteurId() {
        return auteurId;
    }

    public void setAuteurId(Long auteurId) {
        this.auteurId = auteurId;
    }

    public String getAcronyme() { return acronyme; }
    public void setAcronyme(String acronyme) { this.acronyme = acronyme; }
    public String getProgramme() { return programme; }
    public void setProgramme(String programme) { this.programme = programme; }
    public String getReferenceConvention() { return referenceConvention; }
    public void setReferenceConvention(String referenceConvention) { this.referenceConvention = referenceConvention; }
    public BigDecimal getBudget() { return budget; }
    public void setBudget(BigDecimal budget) { this.budget = budget; }
    public Long getCoordinateurId() { return coordinateurId; }
    public void setCoordinateurId(Long coordinateurId) { this.coordinateurId = coordinateurId; }
    public List<ProjetPartenaire> getPartenaires() { return partenaires; }
    public void setPartenaires(List<ProjetPartenaire> partenaires) { this.partenaires = partenaires; }
    public List<ProjetMembre> getMembres() { return membres; }
    public void setMembres(List<ProjetMembre> membres) { this.membres = membres; }
}
