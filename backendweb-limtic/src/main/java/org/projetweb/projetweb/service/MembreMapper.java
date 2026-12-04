package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.springframework.stereotype.Component;

@Component
public class MembreMapper {

    public MembreSimpleDto simple(Chercheur c) {
        String nom = c.getCompte() != null ? c.getCompte().getNom() : null;
        String prenom = c.getCompte() != null ? c.getCompte().getPrenom() : null;
        return new MembreSimpleDto(c.getId(), nomComplet(nom, prenom));
    }

    public DomaineSimpleDto axe(Domaine d) {
        return d == null ? null : new DomaineSimpleDto(d.getId(), d.getNom(), d.getDescription());
    }

    public EtablissementRefDto etablissement(Etablissement e) {
        return e == null ? null
                : new EtablissementRefDto(e.getId(), e.getNom(), e.getUniversite(), e.getVille());
    }

    public DoctorantAdminDto doctorantAdmin(Doctorant d) {
        return new DoctorantAdminDto(d.getId(), d.getNom(), d.getPrenom(), DonneesAudit.masquerCin(d.getCin()),
                etablissement(d.getEtablissement()), d.getSujetThese(),
                d.getDirecteurs().stream().map(this::simple).toList(),
                d.getDateInscription(), d.getAnneePremiereInscription(), d.getStatut(),
                d.getDateSoutenance(), d.getMention(), axe(d.getAxe()), d.getPhotoUrl());
    }

    /** Sans CIN : pour le chercheur connecte. */
    public DoctorantPublicDto doctorantPublic(Doctorant d) {
        return new DoctorantPublicDto(d.getId(), d.getNom(), d.getPrenom(), d.getPhotoUrl(),
                d.getSujetThese(), d.getDirecteurs().stream().map(this::simple).toList(),
                d.getDateInscription(), d.getAnneePremiereInscription(), d.getStatut(),
                d.getDateSoutenance(), d.getMention(), axe(d.getAxe()));
    }

    public MasterienAdminDto masterienAdmin(Masterien m) {
        return new MasterienAdminDto(m.getId(), m.getNom(), m.getPrenom(), DonneesAudit.masquerCin(m.getCin()),
                etablissement(m.getEtablissement()), m.getSujetMemoire(),
                m.getEncadrants().stream().map(this::simple).toList(),
                m.getPromotion(), m.getAnneePremiereInscription(), m.getStatut(),
                m.getDateSoutenance(), m.getMention(), axe(m.getAxe()), m.getPhotoUrl());
    }

    /** Sans CIN : pour le chercheur connecte. */
    public MasterienPublicDto masterienPublic(Masterien m) {
        return new MasterienPublicDto(m.getId(), m.getNom(), m.getPrenom(), m.getPhotoUrl(),
                m.getSujetMemoire(), m.getEncadrants().stream().map(this::simple).toList(),
                m.getPromotion(), m.getStatut(), m.getDateSoutenance(),
                m.getMention(), axe(m.getAxe()));
    }

    public CadreAdminDto cadreAdmin(CadreEquivalent c) {
        return new CadreAdminDto(c.getId(), c.getNom(), c.getPrenom(), DonneesAudit.masquerCin(c.getCin()),
                etablissement(c.getEtablissement()), c.getGrade(),
                c.getDateEntree(), c.getDateSortie(), c.getPhotoUrl());
    }

    private String nomComplet(String nom, String prenom) {
        String n = nom == null ? "" : nom.toUpperCase();
        String p = prenom == null ? "" : prenom;
        return (n + " " + p).trim();
    }
}