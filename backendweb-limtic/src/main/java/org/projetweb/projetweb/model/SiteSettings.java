package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "site_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SiteSettings {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // ── Identité ────────────────────────────────────────────────────────────
    private String nom;
    private String acronyme;
    private String etablissement;
    private String universite;
    private String codeStructure;

    @Column(columnDefinition = "TEXT")
    private String presentation;

    // ── Logos ───────────────────────────────────────────────────────────────
    private String logoClair;
    private String logoSombre;
    private String favicon;

    // ── Contact ─────────────────────────────────────────────────────────────
    private String adresse;
    private String codePostal;
    private String ville;
    private String pays;
    private String telephone;
    private String fax;
    private String email;

    @Column(columnDefinition = "TEXT")
    private String horaires;

    // ── Réseaux sociaux ─────────────────────────────────────────────────────
    private String reseauLinkedin;
    private String reseauTwitter;
    private String reseauYoutube;
    private String reseauGithub;
    private String reseauScholar;
    private String reseauResearchgate;

    @Column(columnDefinition = "TEXT")
    private String reseauxMasquesJson;

    // ── SEO ─────────────────────────────────────────────────────────────────
    private String seoTitre;

    @Column(columnDefinition = "TEXT")
    private String seoDescription;

    @Column(columnDefinition = "TEXT")
    private String seoMotsClesJson;

    private String seoImage;

    // ── Conservation ────────────────────────────────────────────────────────
    private Integer conservationMessagesMois;

    // ── Timestamps ──────────────────────────────────────────────────────────
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
