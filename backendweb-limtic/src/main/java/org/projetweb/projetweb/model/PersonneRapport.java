package org.projetweb.projetweb.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.projetweb.projetweb.security.crypto.CinConverter;
import org.projetweb.projetweb.security.crypto.CinCrypto;

import java.time.LocalDateTime;

@MappedSuperclass
@Getter
@Setter
public abstract class PersonneRapport extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    private String nom;

    @NotBlank
    @Size(max = 100)
    private String prenom;

    @JsonIgnore
    @Convert(converter = CinConverter.class)
    @Column(name = "cin", length = 100)
    private String cin;

    @JsonIgnore
    @Column(name = "cin_hash", length = 64, unique = true)
    private String cinHash;

    @ManyToOne
    @JoinColumn(name = "etablissement_id")
    private Etablissement etablissement;

    @Size(max = 300)
    private String photoUrl;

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