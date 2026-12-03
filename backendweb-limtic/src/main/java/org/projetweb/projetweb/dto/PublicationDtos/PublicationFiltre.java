package org.projetweb.projetweb.dto.PublicationDtos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.QuartileJournal;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.enums.TypePublication;

/**
 * Critères de recherche des publications (H-06). Sert aussi de cible de liaison des
 * paramètres de requête de GET /api/publications/search : les champs réservés au serveur
 * (publieesSeulement, deCompteId, deChercheurId) sont toujours réécrits par le contrôleur/service.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PublicationFiltre {

    /** Texte libre : titre, résumé, DOI, mots-clés, auteurs. */
    private String q;
    private TypePublication type;
    private Integer annee;
    private Integer anneeMin;
    private Integer anneeMax;
    /** Publications dont ce chercheur est auteur. */
    private Long auteurId;
    /** Publications dont ce doctorant est auteur. */
    private Long doctorantId;
    private Long axeId;
    private QuartileJournal quartile;
    private ClasseCore coreRank;
    private Indexation indexation;
    private Boolean estImpactee;
    private Long journalId;
    private Long conferenceId;

    // ─── Réservés à l'administration (ignorés côté public) ───
    private StatutValidation statutValidation;
    private StatutPublication statut;

    // ─── Positionnés par le serveur uniquement ───
    private boolean publieesSeulement;
    /** « Mes publications » : créées par ce compte... */
    private Long deCompteId;
    /** ... ou dont ce chercheur est auteur. */
    private Long deChercheurId;

    /**
     * Applique le périmètre autorisé : un appelant public ne voit que les publications publiées et
     * ne peut pas utiliser les filtres réservés à l'administration ni « mes publications ».
     */
    public PublicationFiltre restreindre(boolean admin) {
        if (admin) {
            publieesSeulement = false;
        } else {
            publieesSeulement = true;
            statut = null;
            statutValidation = null;
        }
        deCompteId = null;
        deChercheurId = null;
        return this;
    }
}
