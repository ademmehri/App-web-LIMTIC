package org.projetweb.projetweb.model.ModeratorModel;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Partenaire d'un projet (BUG-21) : établissement, pays et rôle dans le consortium. */
@Embeddable
public class ProjetPartenaire {

    @NotBlank(message = "Indiquez l’établissement de chaque partenaire.")
    @Size(max = 200)
    @Column(length = 200)
    private String etablissement;

    @Size(max = 100)
    @Column(length = 100)
    private String pays;

    /** COORDINATEUR ou PARTENAIRE. */
    @Size(max = 20)
    @Column(length = 20)
    private String role;

    public ProjetPartenaire() {
    }

    public ProjetPartenaire(String etablissement, String pays, String role) {
        this.etablissement = etablissement;
        this.pays = pays;
        this.role = role;
    }

    public String getEtablissement() { return etablissement; }
    public void setEtablissement(String etablissement) { this.etablissement = etablissement; }
    public String getPays() { return pays; }
    public void setPays(String pays) { this.pays = pays; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
}
