
package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "conventions")
public class Convention {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer annee;

    @Column(nullable = false, unique = true)
    private String reference;

    private String type;

    private String partenaire;

    /** Pays du partenaire (rubrique F16 du rapport). */
    private String pays;

    @Column(columnDefinition = "TEXT")
    private String objet;

    private LocalDate dateDebut;

    private LocalDate dateFin;

    private String fichierPdfPath;

    private String fichierPdfName;

    private LocalDateTime createdAt;

    @PrePersist
    public void prePersist() {
        createdAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Integer getAnnee() {
        return annee;
    }

    public void setAnnee(Integer annee) {
        this.annee = annee;
    }

    public String getReference() {
        return reference;
    }

    public void setReference(String reference) {
        this.reference = reference;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getPays() {
        return pays;
    }

    public void setPays(String pays) {
        this.pays = pays;
    }

    public String getPartenaire() {
        return partenaire;
    }

    public void setPartenaire(String partenaire) {
        this.partenaire = partenaire;
    }

    public String getObjet() {
        return objet;
    }

    public void setObjet(String objet) {
        this.objet = objet;
    }

    public LocalDate getDateDebut() {
        return dateDebut;
    }

    public void setDateDebut(LocalDate dateDebut) {
        this.dateDebut = dateDebut;
    }

    public LocalDate getDateFin() {
        return dateFin;
    }

    public void setDateFin(LocalDate dateFin) {
        this.dateFin = dateFin;
    }

    public String getFichierPdfPath() {
        return fichierPdfPath;
    }

    public void setFichierPdfPath(String fichierPdfPath) {
        this.fichierPdfPath = fichierPdfPath;
    }

    public String getFichierPdfName() {
        return fichierPdfName;
    }

    public void setFichierPdfName(String fichierPdfName) {
        this.fichierPdfName = fichierPdfName;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
