package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.PublicationDtos.*;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.Indexation;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Conversion Publication -> PublicationResponse. À appeler dans une transaction (champs LAZY). */
@Component
public class PublicationMapper {

    public PublicationResponse versResponse(Publication p, Map<Indexation, Boolean> regles) {
        Compte c = p.getCompte();
        List<AuteurResponse> auteurs = p.getAuteurs().stream()
                .map(PublicationMapper::versAuteurResponse)
                .collect(Collectors.toList());

        // Champs historiques lus par le frontend actuel (voir PublicationResponse)
        String nomAffiche;
        String compteNom;
        String comptePrenom;
        if (!auteurs.isEmpty()) {
            nomAffiche = auteurs.stream().map(AuteurResponse::getNomComplet)
                    .collect(Collectors.joining(", "));
            compteNom = auteurs.get(0).getNom();
            comptePrenom = auteurs.get(0).getPrenom();
        } else {
            nomAffiche = c.getPrenom() + " " + c.getNom();
            compteNom = c.getNom();
            comptePrenom = c.getPrenom();
        }

        Journal j = p.getJournal();
        Conference cf = p.getConference();

        return PublicationResponse.builder()
                .id(p.getId())
                .titre(p.getTitre())
                .resume(p.getResume())
                .doi(p.getDoi())
                .nomFichierPdf(p.getNomFichierPdf())
                .aUnFichierPdf(StringUtils.hasText(p.getCheminFichierPdf()) || p.getDocumentId() != null)
                .anneePublication(p.getAnneePublication())
                .statut(p.statutHistoriqueCalcule())
                .motsCles(new ArrayList<>(p.getMotsCles()))
                .compteId(c.getId())
                .auteurNomComplet(nomAffiche)
                .compteNom(compteNom)
                .comptePrenom(comptePrenom)
                .dateCreation(p.getDateCreation())
                .dateDerniereModification(p.getDateDerniereModification())
                .type(p.typeEffectif())
                .statutValidation(p.getStatutValidation())
                .motifRejet(p.getMotifRejet())
                .anneeReference(p.getAnneeReference())
                .auteurs(auteurs)
                .journal(j == null ? null : new JournalDto(j.getId(), j.getNom(), j.getIssn(),
                        j.getEditeur(), j.getQuartile(), j.getImpactFactor(), j.getSnip(),
                        j.getSourceClassement()))
                .conference(cf == null ? null : new ConferenceDto(cf.getId(), cf.getNom(),
                        cf.getAcronyme(), cf.getCoreRank(), cf.getIndexation(), cf.getSourceClassement()))
                .volume(p.getVolume())
                .numero(p.getNumero())
                .pages(p.getPages())
                .impactFactor(p.getImpactFactor())
                .quartile(p.getQuartile())
                .snip(p.getSnip())
                .lieu(p.getLieu())
                .pays(p.getPays())
                .coreRank(p.getCoreRank())
                .editeur(p.getEditeur())
                .edition(p.getEdition())
                .isbn(p.getIsbn())
                .indexation(p.getIndexation())
                .estImpactee(p.getIndexation() != null
                        && Boolean.TRUE.equals(regles.get(p.getIndexation())))
                .axes(p.getAxes().stream()
                        .map(d -> new AxeRefDto(d.getId(), d.getNom()))
                        .collect(Collectors.toList()))
                .documentId(p.getDocumentId())
                .build();
    }

    public static AuteurResponse versAuteurResponse(AuteurPublication a) {
        String type;
        Long membreId = null;
        String nom;
        String prenom;
        if (a.getChercheur() != null) {
            Chercheur ch = a.getChercheur();
            type = "CHERCHEUR";
            membreId = ch.getId();
            nom = ch.getCompte() == null ? "" : ch.getCompte().getNom();
            prenom = ch.getCompte() == null ? "" : ch.getCompte().getPrenom();
        } else if (a.getDoctorant() != null) {
            type = "DOCTORANT";
            membreId = a.getDoctorant().getId();
            nom = a.getDoctorant().getNom();
            prenom = a.getDoctorant().getPrenom();
        } else if (a.getCadre() != null) {
            type = "CADRE";
            membreId = a.getCadre().getId();
            nom = a.getCadre().getNom();
            prenom = a.getCadre().getPrenom();
        } else {
            type = "EXTERNE";
            nom = a.getNomExterne();
            prenom = a.getPrenomExterne();
        }
        return AuteurResponse.builder()
                .ordre(a.getOrdre())
                .typeAuteur(type)
                .membreId(membreId)
                .interne(a.estInterne())
                .nom(nom)
                .prenom(prenom)
                .nomComplet(joindre(prenom, nom))
                .build();
    }

    /** « Prénom Nom » (affichage). */
    public static String joindre(String prenom, String nom) {
        return ((prenom == null ? "" : prenom.trim()) + " " + (nom == null ? "" : nom.trim())).trim();
    }

    /** « Nom Prénom » (clé de tri par auteur). */
    public static String nomPourTri(AuteurPublication a) {
        AuteurResponse r = versAuteurResponse(a);
        return joindre(r.getNom(), r.getPrenom());
    }
}
