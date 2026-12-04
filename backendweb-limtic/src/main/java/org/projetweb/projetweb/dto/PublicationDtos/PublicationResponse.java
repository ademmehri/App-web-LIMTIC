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
    /** Déposant (compte qui a soumis la publication). */
    private String comptePrenom;
    private String compteNom;
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    // ── Modèle bibliographique (BUG-10) ──
    private String type;
    /** Revue, conférence, ouvrage ou institution selon le type. */
    private String venue;
    private String editeur;
    private List<String> indexations;
    private String quartile;
    /** Quartile SJR (revue) ou rang CORE (conférence). */
    private Classement classement;
    private List<AxeRef> axes;
    private String visibilite;
    /** Le PDF est téléchargeable par tous les visiteurs. */
    private boolean pdfPublic;
    /** Motif du dernier rejet (BUG-12). */
    private String motifRejet;
    /** Détails au format de l'assistant (rechargement sans perte). */
    private PublicationDetailsDto details;

    public record Classement(String systeme, String niveau) {}

    public record AxeRef(Long id, String nom) {}
}