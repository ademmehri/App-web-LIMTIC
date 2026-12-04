package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Fichier produit par une génération (une version × un format). */
@Entity
@Table(name = "rapport_fichiers")
@Getter @Setter @NoArgsConstructor
public class RapportFichier {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long versionId;

    /** DOCX, PDF ou XLSX. */
    @Column(nullable = false, length = 6)
    private String format;

    @Column(nullable = false, length = 200)
    private String nom;

    @Column(nullable = false, length = 400)
    private String chemin;

    private long taille;

    @Column(length = 64)
    private String sha256;

    private int telechargements = 0;
}
