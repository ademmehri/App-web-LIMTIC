package org.projetweb.projetweb.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.projetweb.projetweb.model.enums.CategorieMembre;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.security.crypto.CinConverter;
import org.projetweb.projetweb.security.crypto.CinCrypto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "chercheurs")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Chercheur extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 20)
    @Column(unique = true)
    private String telephone;

    @NotBlank
    @Size(max = 200)
    private String institution;

    @OneToOne(cascade = CascadeType.ALL)
    @JoinColumn(name = "compte_id", referencedColumnName = "id")
    private Compte compte;

    @ManyToMany(fetch = FetchType.EAGER, cascade = CascadeType.PERSIST)
    @JoinTable(
            name = "chercheur_domaines",
            joinColumns = @JoinColumn(name = "chercheur_id"),
            inverseJoinColumns = @JoinColumn(name = "domaine_id")
    )
    @Builder.Default
    private List<Domaine> domaines = new ArrayList<>();

    // ── I-01 : profil enrichi (tous les champs sont nullables) ─────────────
    @Size(max = 100)
    private String grade;

    @Size(max = 150)
    private String specialite;

    @Size(max = 50)
    private String bureau;

    @Size(max = 100)
    private String orcid;

    @Size(max = 300)
    private String googleScholarUrl;

    @Size(max = 300)
    private String researchGateUrl;

    @Size(max = 300)
    private String linkedinUrl;

    @Column(columnDefinition = "TEXT")
    private String biographie;

    @Size(max = 300)
    private String photoUrl;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private StatutChercheur statut = StatutChercheur.ACTIF;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private CategorieMembre categorie = CategorieMembre.ENSEIGNANT_CHERCHEUR;

    private LocalDate dateEntree;
    private LocalDate dateSortie;

    @ManyToOne
    @JoinColumn(name = "etablissement_id")
    private Etablissement etablissement;

    // ── Page du directeur ──────────────────────────────────────────────────
    @Builder.Default
    private Boolean directeur = false;

    @Column(columnDefinition = "TEXT")
    private String motDuDirecteur;

    // ── I-04 : CIN chiffre, jamais serialise en JSON ───────────────────────
    @JsonIgnore
    @Convert(converter = CinConverter.class)
    @Column(name = "cin", length = 100)
    private String cin;

    @JsonIgnore
    @Column(name = "cin_hash", length = 64, unique = true)
    private String cinHash;

    /** Le CIN n'est jamais renvoyé ; le formulaire d'administration sait seulement s'il est déjà saisi. */
    @JsonProperty(value = "cinRenseigne", access = JsonProperty.Access.READ_ONLY)
    public boolean isCinRenseigne() {
        return cin != null && !cin.isBlank();
    }

    @Column(updatable = false)
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    @PrePersist
    protected void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
        cinHash = (cin == null) ? null : CinCrypto.hash(cin);
    }

    @PreUpdate
    protected void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
        cinHash = (cin == null) ? null : CinCrypto.hash(cin);
    }
}