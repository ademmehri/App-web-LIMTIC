package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.MasterSoutenu;
import org.projetweb.projetweb.model.Masterien;
import org.projetweb.projetweb.model.These;
import org.projetweb.projetweb.model.events.DoctorantSoutenuEvent;
import org.projetweb.projetweb.model.events.MasterienDiplomeEvent;
import org.projetweb.projetweb.repository.MasterSoutenuRepository;
import org.projetweb.projetweb.repository.TheseRepository;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.util.ArrayList;

@Service
@RequiredArgsConstructor
public class ReutilisationService {

    private final TheseRepository theseRepository;
    private final MasterSoutenuRepository masterRepository;

    /** Doctorant "soutenu" -> these pre-remplie (titre a completer). */
    @EventListener
    public void surDoctorantSoutenu(DoctorantSoutenuEvent e) {
        Doctorant d = e.doctorant();
        if (d.getId() == null || theseRepository.existsByDoctorantId(d.getId())) return;
        These t = new These();
        preRemplirThese(t, d);
        theseRepository.save(t);
    }

    /** Mastérien "diplome" -> mastere pre-rempli. */
    @EventListener
    public void surMasterienDiplome(MasterienDiplomeEvent e) {
        Masterien m = e.masterien();
        if (m.getId() == null || masterRepository.existsByEtudiantId(m.getId())) return;
        MasterSoutenu ms = new MasterSoutenu();
        preRemplirMaster(ms, m);
        masterRepository.save(ms);
    }

    public void preRemplirThese(These t, Doctorant d) {
        t.setDoctorant(d);
        t.setSujet(d.getSujetThese());
        t.setAnneePremiereInscription(d.getAnneePremiereInscription());
        t.setEncadrants(new ArrayList<>(d.getDirecteurs()));
        t.setDateSoutenance(d.getDateSoutenance());
        t.setMention(d.getMention());
        if (d.getDateSoutenance() != null) {
            t.setAnneeSoutenance(d.getDateSoutenance().getYear());
            t.setAnneeReference(d.getDateSoutenance().getYear());
        }
    }

    public void preRemplirMaster(MasterSoutenu ms, Masterien m) {
        ms.setEtudiant(m);
        ms.setSujet(m.getSujetMemoire());
        ms.setAnneePremiereInscription(m.getAnneePremiereInscription());
        ms.setEncadrants(new ArrayList<>(m.getEncadrants()));
        ms.setDateSoutenance(m.getDateSoutenance());
        ms.setMention(m.getMention());
        if (m.getDateSoutenance() != null) {
            ms.setAnneeSoutenance(m.getDateSoutenance().getYear());
            ms.setAnneeReference(m.getDateSoutenance().getYear());
        }
    }
}