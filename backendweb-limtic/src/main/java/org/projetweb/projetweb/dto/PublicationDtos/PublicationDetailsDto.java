package org.projetweb.projetweb.dto.PublicationDtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

/**
 * Détails bibliographiques d'une publication, au format de l'assistant du front ({@code PublicationDetails}) :
 * reçus dans la partie JSON {@code details} du multipart et renvoyés tels quels dans la réponse, pour que
 * l'assistant recharge une fiche sans perte (BUG-10).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PublicationDetailsDto {

    /** REVUE, CONFERENCE_INTERNATIONALE, CONFERENCE_NATIONALE, CHAPITRE, OUVRAGE, RAPPORT_TECHNIQUE. */
    private String type;

    // Revue
    private String journal;
    private String volume;
    private String numero;
    private String pages;
    private String issn;
    private String quartile;
    private String facteurImpact;
    @Builder.Default
    private List<String> indexation = new ArrayList<>();

    // Conférence
    private String conference;
    private String lieu;
    private String pays;
    /** AAAA-MM-JJ. */
    private String dateDebut;
    private String dateFin;
    private String rangCore;

    // Chapitre, ouvrage
    private String ouvrage;
    private String editeur;
    private String isbn;

    // Rapport technique
    private String institution;
    private String numeroRapport;

    // Commun
    @Builder.Default
    private List<AuteurDto> auteurs = new ArrayList<>();
    /** Identifiants des axes (domaines). */
    @Builder.Default
    private List<Long> axes = new ArrayList<>();
    /** PUBLIC, RESUME, INTERNE, PRIVE. */
    private String visibilite;

    /** Auteur dans l'ordre de signature. */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuteurDto {
        /** Clé de liste côté front (non stockée). */
        private String key;
        private boolean interne;
        /** Slug de la fiche ({@code nom-prenom-id}) pour un auteur interne. */
        private String ref;
        /** « chercheur » (par défaut) ou « doctorant ». */
        private String kind;
        private String prenom;
        private String nom;
        private String etablissement;
        private String photoUrl;
        /** Fiche reliée (réponse seulement). */
        private Long chercheurId;
        private Long doctorantId;
    }
}
