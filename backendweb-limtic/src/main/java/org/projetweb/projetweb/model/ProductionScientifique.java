package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Base des formulaires F8 (ouvrage), F10 (brevet) et F11 (obtention végétale) du rapport d'activité.
 * Champs communs : titre, année, auteurs internes (chercheurs) et externes (texte).
 * Hérite du suivi commun de FormulaireBase (statut, année de référence, créé/validé par, motif de rejet).
 */
@MappedSuperclass
@Getter
@Setter
public abstract class ProductionScientifique extends FormulaireBase implements FormulaireValidable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Titre de l'ouvrage, intitulé du brevet ou dénomination de la variété. */
    @NotBlank
    @Size(max = 255)
    @Column(nullable = false)
    private String titre;

    /** Année de publication / de dépôt / d'obtention. */
    @Column(nullable = false)
    private int annee;

    /** Auteurs, inventeurs ou obtenteurs membres du laboratoire. */
    @ManyToMany(fetch = FetchType.LAZY)
    private List<Chercheur> chercheurs = new ArrayList<>();

    /** Auteurs, inventeurs ou obtenteurs extérieurs au laboratoire (« Prénom Nom »). */
    @ElementCollection
    @Column(name = "nom_complet", length = 200)
    private List<String> auteursExternes = new ArrayList<>();

    @Column(updatable = false)
    private LocalDateTime dateCreation;

    private LocalDateTime dateDerniereModification;

    /** Catégorie dans l'URL /api/forms/{categorie}. */
    public abstract String categorie();

    protected abstract List<String> champsSpecifiquesManquants();

    @PrePersist
    protected void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }

    @Override
    public String libelleFormulaire() {
        return titre == null ? "" : titre;
    }

    @Override
    public List<String> champsManquantsFormulaire() {
        List<String> m = new ArrayList<>();
        if (titre == null || titre.isBlank()) m.add("titre");
        if (annee < 1900) m.add("année");
        if (chercheurs.isEmpty() && auteursExternes.isEmpty()) m.add("auteurs");
        m.addAll(champsSpecifiquesManquants());
        return m;
    }

    /** Le créateur de la fiche ou un chercheur du laboratoire listé parmi les auteurs. */
    @Override
    public boolean estProprietaireFormulaire(Chercheur chercheur) {
        if (chercheur == null) return false;
        if (chercheur.getCompte() != null && getCreePar() != null
                && getCreePar().equalsIgnoreCase(chercheur.getCompte().getEmail())) {
            return true;
        }
        return chercheurs.stream().anyMatch(c -> c.getId() != null && c.getId().equals(chercheur.getId()));
    }
}
