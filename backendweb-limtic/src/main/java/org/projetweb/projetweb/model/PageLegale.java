package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "page_legale")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PageLegale {

    @Id
    @Column(length = 50)
    private String code; // "confidentialite" | "mentions-legales"

    private String titre;

    @Column(columnDefinition = "TEXT")
    private String introduction;

    @Column(columnDefinition = "TEXT")
    private String enBrefJson; // JSON array

    @Column(columnDefinition = "TEXT")
    private String contenu;

    @Column(length = 20)
    @Builder.Default
    private String statut = "BROUILLON";

    private LocalDateTime dateMiseAJour;

    @Column(columnDefinition = "TEXT")
    private String versionsJson; // JSON array of { date, resume, auteur }

    // Compléments (partagés entre les deux pages)
    private String hebergeur;
    private String declarationInpdp;

    // Durées de conservation
    private String dureeComptes;
    private String dureeMembres;
    private String dureeJournal;
}
