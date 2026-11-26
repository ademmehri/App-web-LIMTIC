package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.model.Habilitation;
import org.projetweb.projetweb.model.MasterSoutenu;
import org.projetweb.projetweb.model.PersonneRapport;
import org.projetweb.projetweb.model.These;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class FormulaireMapper {

    private final MembreMapper membreMapper;

    public TheseDto these(These t) {
        return new TheseDto(t.getId(), t.getTitre(), t.getAnneeSoutenance(),
                t.getAnneePremiereInscription(), t.getSujet(),
                t.getEncadrants().stream().map(membreMapper::simple).toList(),
                personne(t.getDoctorant()), t.getDateSoutenance(), t.getMention(),
                t.getStatutValidation(), t.getAnneeReference(), t.getMotifRejet(),
                t.getValidePar(), t.getValideLe());
    }

    public MasterSoutenuDto master(MasterSoutenu m) {
        return new MasterSoutenuDto(m.getId(), m.getAnneeSoutenance(),
                m.getAnneePremiereInscription(), m.getSujet(),
                m.getEncadrants().stream().map(membreMapper::simple).toList(),
                personne(m.getEtudiant()), m.getDateSoutenance(), m.getMention(),
                m.getStatutValidation(), m.getAnneeReference(), m.getMotifRejet(),
                m.getValidePar(), m.getValideLe());
    }

    public HabilitationDto habilitation(Habilitation h) {
        return new HabilitationDto(h.getId(), h.getTitre(),
                h.getTitulaire() == null ? null : membreMapper.simple(h.getTitulaire()),
                h.getAnneeSoutenance(),
                h.getEncadreur() == null ? null : membreMapper.simple(h.getEncadreur()),
                h.getNature(), h.getStatutValidation(), h.getAnneeReference(),
                h.getMotifRejet(), h.getValidePar(), h.getValideLe());
    }

    private MembreSimpleDto personne(PersonneRapport p) {
        if (p == null) return null;
        String nom = p.getNom() == null ? "" : p.getNom().toUpperCase();
        String prenom = p.getPrenom() == null ? "" : p.getPrenom();
        return new MembreSimpleDto(p.getId(), (nom + " " + prenom).trim());
    }
}