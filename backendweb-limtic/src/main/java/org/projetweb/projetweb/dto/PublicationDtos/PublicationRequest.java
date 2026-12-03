package org.projetweb.projetweb.dto.PublicationDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.QuartileJournal;
import org.projetweb.projetweb.model.enums.TypePublication;

import java.util.ArrayList;
import java.util.List;

/**
 * Requête de création / modification d'une publication.
 *
 * <p>Deux façons de l'utiliser :
 * <ul>
 *   <li>multipart/form-data (écrans actuels) : seuls titre, résumé, DOI, année et mots-clés
 *       sont envoyés ; les champs absents conservent leur valeur ;</li>
 *   <li>application/json (nouveaux écrans) : remplacement complet, avec types, venues, auteurs, axes.</li>
 * </ul>
 * Les champs ajoutés pour H-01 à H-06 sont tous optionnels.
 */
@Data
public class PublicationRequest {

    @NotBlank(message = "Le titre est obligatoire")
    @Size(max = 255, message = "Le titre ne doit pas dépasser 255 caractères")
    private String titre;

    @Size(max = 2000, message = "Le résumé ne doit pas dépasser 2000 caractères")
    private String resume;

    @Size(max = 255, message = "Le DOI ne doit pas dépasser 255 caractères")
    private String doi;

    @Min(value = 1900, message = "L'année de publication doit être valide")
    @Max(value = 2100, message = "L'année de publication doit être valide")
    private int anneePublication;

    private List<String> motsCles = new ArrayList<>();

    // ─── H-01 : type et champs par type ───
    private TypePublication type;

    // ─── H-02 : venues (par identifiant, ou par nom : créée si elle n'existe pas) ───
    private Long journalId;
    @Size(max = 255) private String journalNom;
    private Long conferenceId;
    @Size(max = 255) private String conferenceNom;

    @Size(max = 30) private String volume;
    @Size(max = 30) private String numero;
    @Size(max = 50) private String pages;
    private Double impactFactor;
    private QuartileJournal quartile;
    private Double snip;

    @Size(max = 200) private String lieu;
    @Size(max = 100) private String pays;
    private ClasseCore coreRank;

    @Size(max = 200) private String editeur;
    @Size(max = 100) private String edition;
    @Size(max = 30) private String isbn;

    // ─── H-04 ───
    private Indexation indexation;

    // ─── H-03 : null = inchangé ; à la création, le soumetteur est ajouté s'il a une fiche chercheur ───
    @Valid
    private List<AuteurRequest> auteurs;

    // ─── H-06 : axes de recherche (identifiants de Domaine) ; null = inchangé ───
    private List<Long> axeIds;

    // ─── H-05 / rapport ───
    /** JSON uniquement : true = enregistrer en brouillon, false/absent = soumettre. */
    private Boolean brouillon;
    /** Année du rapport d'activité ; par défaut l'année de publication. */
    private Integer anneeReference;
}
