package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.Size;

/**
 * Membre de l'équipe d'un projet (BUG-21) : chercheur ou doctorant du laboratoire, désigné par l'identifiant de sa
 * fiche. Le nom est recopié depuis la fiche à l'enregistrement : la réponse publique n'expose que nom, prénom et rôle.
 */
@Embeddable
public class ProjetMembre {

    /** CHERCHEUR ou DOCTORANT. */
    @Column(name = "type_membre", length = 12)
    private String type;

    @Column(name = "ref_id")
    private Long refId;

    @Size(max = 100)
    @Column(length = 100)
    private String prenom;

    @Size(max = 100)
    @Column(length = 100)
    private String nom;

    @Size(max = 100)
    @Column(length = 100)
    private String role;

    public ProjetMembre() {
    }

    public ProjetMembre(String type, Long refId, String prenom, String nom, String role) {
        this.type = type;
        this.refId = refId;
        this.prenom = prenom;
        this.nom = nom;
        this.role = role;
    }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public Long getRefId() { return refId; }
    public void setRefId(Long refId) { this.refId = refId; }
    public String getPrenom() { return prenom; }
    public void setPrenom(String prenom) { this.prenom = prenom; }
    public String getNom() { return nom; }
    public void setNom(String nom) { this.nom = nom; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
}
