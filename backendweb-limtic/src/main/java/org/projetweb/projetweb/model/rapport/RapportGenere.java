package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Fichier produit par une génération (une version × un format), ou PDF signé déposé sur la version finale
 * ({@code signe}). Jamais modifié après écriture : l'empreinte SHA-256 permet de le vérifier.
 */
@Entity
@Table(name = "rapport_fichiers", indexes = @Index(columnList = "version_id"))
@Getter
@Setter
@NoArgsConstructor
public class RapportGenere {

    public enum Format { DOCX, PDF, XLSX, ZIP }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(name = "version_id")
    private RapportVersion version;

    @Column(nullable = false)
    private Integer annee;

    /** Numéro de la version (v1, v2…). */
    @Column(nullable = false)
    private Integer numero;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RapportVersion.Nature nature;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Format format;

    @Column(nullable = false, length = 200)
    private String nom;

    private long taille;

    @Column(nullable = false, length = 64)
    private String sha256;

    private boolean avecCin;

    /** PDF signé par le directeur, déposé après la génération. */
    private boolean signe;

    @Column(length = 200)
    private String auteur;

    @Column(name = "date_fichier", nullable = false)
    private LocalDateTime date;

    /** Chemin sur le disque du serveur (jamais renvoyé au navigateur). */
    @Column(nullable = false, length = 500)
    private String chemin;

    /** Moteur utilisé pour un PDF (LibreOffice ou OpenPDF). */
    @Column(length = 30)
    private String moteur;
}
