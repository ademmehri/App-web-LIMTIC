
package org.projetweb.projetweb.dto.ModeratorDto;

import org.projetweb.projetweb.model.ModeratorModel.ProjetMembre;
import org.projetweb.projetweb.model.ModeratorModel.ProjetPartenaire;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class ProjectDto {

    private String title;
    private String description;
    private LocalDate startDate;
    private LocalDate endDate;
    private boolean featured;
    private String imageUrl;
    private String technologies;
    private String projectUrl;

    // Nouveaux champs F17
    private String coordinator;
    private String type;
    private String funder;
    private String researchAxis;

    // Modèle complet (BUG-21)
    private String acronyme;
    private String programme;
    private String referenceConvention;
    /** Budget total (TND). */
    private BigDecimal budget;
    /** Fiche du chercheur coordinateur ; son nom remplace {@code coordinator}. */
    private Long coordinateurId;
    private List<ProjetPartenaire> partenaires = new ArrayList<>();
    /** Équipe : {@code type} (CHERCHEUR, DOCTORANT), {@code refId} (fiche) et {@code role} ; nom repris de la fiche. */
    private List<ProjetMembre> membres = new ArrayList<>();

    public ProjectDto() {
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

    // Getters et setters F17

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
}
