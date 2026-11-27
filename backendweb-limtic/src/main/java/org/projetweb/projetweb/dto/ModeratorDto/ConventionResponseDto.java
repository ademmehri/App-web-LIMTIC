
package org.projetweb.projetweb.dto.ModeratorDto;

import org.projetweb.projetweb.model.ModeratorModel.Convention;

import java.time.LocalDate;
import java.time.LocalDateTime;

public class ConventionResponseDto {

    private Long id;
    private Integer annee;
    private String reference;
    private String type;
    private String partenaire;
    private String objet;
    private LocalDate dateDebut;
    private LocalDate dateFin;
    private String fichierPdfName;
    private String fichierPdfUrl;
    private LocalDateTime createdAt;

    public ConventionResponseDto(Convention convention) {
        this.id = convention.getId();
        this.annee = convention.getAnnee();
        this.reference = convention.getReference();
        this.type = convention.getType();
        this.partenaire = convention.getPartenaire();
        this.objet = convention.getObjet();
        this.dateDebut = convention.getDateDebut();
        this.dateFin = convention.getDateFin();
        this.fichierPdfName = convention.getFichierPdfName();

        if (convention.getFichierPdfPath() != null) {
            this.fichierPdfUrl = "/api/moderateur/conventions/" + convention.getId() + "/pdf";
        }

        this.createdAt = convention.getCreatedAt();
    }

    public Long getId() {
        return id;
    }

    public Integer getAnnee() {
        return annee;
    }

    public String getReference() {
        return reference;
    }

    public String getType() {
        return type;
    }

    public String getPartenaire() {
        return partenaire;
    }

    public String getObjet() {
        return objet;
    }

    public LocalDate getDateDebut() {
        return dateDebut;
    }

    public LocalDate getDateFin() {
        return dateFin;
    }

    public String getFichierPdfName() {
        return fichierPdfName;
    }

    public String getFichierPdfUrl() {
        return fichierPdfUrl;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
