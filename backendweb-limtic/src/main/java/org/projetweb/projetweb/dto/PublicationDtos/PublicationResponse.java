package org.projetweb.projetweb.dto.PublicationDtos;

import lombok.Builder;
import lombok.Data;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.QuartileJournal;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.enums.TypePublication;

import java.time.LocalDateTime;
import java.util.List;

/**
 * DTO de réponse — on n'expose jamais l'entité directement
 * pour éviter de sérialiser le Compte complet (mot de passe, etc.).
 *
 * <p>Compatibilité : les champs historiques sont conservés. Attention, {@code aUnFichierPdf}
 * est sérialisé « aunFichierPdf » (convention Lombok/Jackson) : ne pas renommer le champ.
 */
@Data
@Builder
public class PublicationResponse {

    // ─── Champs historiques (ne pas retirer : le frontend actuel les lit) ───
    private Long id;
    private String titre;
    private String resume;
    private String doi;
    private String nomFichierPdf;
    private boolean aUnFichierPdf;
    private int anneePublication;
    /** Statut historique : BROUILLON, EN_ATTENTE, PUBLIEE ou REJETEE. */
    private StatutPublication statut;
    private List<String> motsCles;

    /** Compte qui a créé la fiche. */
    private Long compteId;
    /**
     * Nom complet affiché : auteurs de la publication (séparés par une virgule) ou, à défaut,
     * titulaire du compte.
     */
    private String auteurNomComplet;
    /** Champs historiques lus par la page d'accueil : alimentés par le PREMIER AUTEUR s'il existe. */
    private String compteNom;
    private String comptePrenom;
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    // ─── Nouveaux champs ───
    private TypePublication type;
    private StatutValidation statutValidation;
    private String motifRejet;
    private Integer anneeReference;
    private List<AuteurResponse> auteurs;
    private JournalDto journal;
    private ConferenceDto conference;
    private String volume;
    private String numero;
    private String pages;
    private Double impactFactor;
    private QuartileJournal quartile;
    private Double snip;
    private String lieu;
    private String pays;
    private ClasseCore coreRank;
    private String editeur;
    private String edition;
    private String isbn;
    private Indexation indexation;
    /** Calculé via la table configurable indexation -> impactée. */
    private boolean estImpactee;
    private List<AxeRefDto> axes;
    private Long documentId;

    /** Renseigné uniquement à la création / modification : doublons probables (titre identique). */
    private List<String> avertissements;
}
