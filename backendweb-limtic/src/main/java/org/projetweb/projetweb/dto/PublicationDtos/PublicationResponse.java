package org.projetweb.projetweb.dto.PublicationDtos;

import lombok.Builder;
import lombok.Data;
import org.projetweb.projetweb.model.Publication.StatutPublication;

import java.time.LocalDateTime;
import java.util.List;

/**
 * DTO de réponse — on n'expose jamais l'entité directement
 * pour éviter de sérialiser le Compte complet (mot de passe, etc.).
 */
@Data
@Builder
public class PublicationResponse {

    private Long id;
    private String titre;
    private String resume;
    private String doi;
    private String nomFichierPdf;
    private boolean aUnFichierPdf;
    private int anneePublication;
    private StatutPublication statut;
    private List<String> motsCles;

    // Infos minimales sur l'auteur
    private Long compteId;
    private String auteurNomComplet;
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;
}