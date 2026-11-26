package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.MasterSoutenuDto;
import org.projetweb.projetweb.dto.MembreDtos.MasterSoutenuRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.MasterSoutenu;
import org.projetweb.projetweb.model.Masterien;
import org.projetweb.projetweb.repository.MasterSoutenuRepository;
import org.projetweb.projetweb.repository.MasterienRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class MasterSoutenuService {

    private final MasterSoutenuRepository repository;
    private final MasterienRepository masterienRepository;
    private final ReferentielResolver resolver;
    private final ReutilisationService reutilisation;
    private final WorkflowService workflow;
    private final FormulaireMapper mapper;

    @Transactional(readOnly = true)
    public List<MasterSoutenuDto> lister(String q) {
        return repository.findAll().stream()
                .filter(m -> Saisie.correspond(q, m.getSujet(),
                        m.getEtudiant() != null ? m.getEtudiant().getNom() : null))
                .sorted(Comparator.comparing((MasterSoutenu m) -> m.getId()))
                .map(mapper::master)
                .toList();
    }

    @Transactional(readOnly = true)
    public MasterSoutenuDto obtenir(Long id) {
        return mapper.master(trouver(id));
    }

    public MasterSoutenuDto creer(MasterSoutenuRequest r) {
        if (r.etudiantId() == null) {
            throw new IllegalArgumentException("L'étudiant est obligatoire.");
        }
        Masterien etu = masterienRepository.findById(r.etudiantId())
                .orElseThrow(() -> new ResourceNotFoundException("Masterien", r.etudiantId()));
        if (repository.existsByEtudiantId(etu.getId())) {
            throw new IllegalArgumentException("Un mastère soutenu existe déjà pour cet étudiant.");
        }
        MasterSoutenu m = new MasterSoutenu();
        reutilisation.preRemplirMaster(m, etu);
        appliquer(m, r);
        return mapper.master(repository.save(m));
    }

    public MasterSoutenuDto modifier(Long id, MasterSoutenuRequest r) {
        MasterSoutenu m = trouver(id);
        workflow.preparerModification(m);
        appliquer(m, r);
        return mapper.master(repository.save(m));
    }

    public void supprimer(Long id) {
        repository.delete(trouver(id));
        repository.flush();
    }

    // ─── Chercheur connecte ────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<MasterSoutenuDto> listerPourChercheur(Chercheur c) {
        return repository.findByEncadrants_Id(c.getId()).stream().map(mapper::master).toList();
    }

    public MasterSoutenuDto completerPourChercheur(Chercheur c, Long id, MasterSoutenuRequest r) {
        MasterSoutenu m = trouver(id);
        boolean encadre = m.getEncadrants().stream().anyMatch(x -> x.getId().equals(c.getId()));
        if (!encadre) {
            throw new AccessDeniedException("Ce mastère n'est pas encadré par vous.");
        }
        workflow.preparerModification(m);
        appliquer(m, new MasterSoutenuRequest(r.anneeSoutenance(), r.anneePremiereInscription(),
                r.sujet(), null, null, r.dateSoutenance(), r.mention()));
        return mapper.master(repository.save(m));
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    private MasterSoutenu trouver(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MasterSoutenu", id));
    }

    private void appliquer(MasterSoutenu m, MasterSoutenuRequest r) {
        if (r.anneeSoutenance() != null) {
            m.setAnneeSoutenance(r.anneeSoutenance());
            m.setAnneeReference(r.anneeSoutenance());
        }
        if (r.anneePremiereInscription() != null) m.setAnneePremiereInscription(r.anneePremiereInscription());
        if (Saisie.renseigne(r.sujet())) m.setSujet(r.sujet().trim());
        if (r.encadrantIds() != null && !r.encadrantIds().isEmpty()) {
            m.setEncadrants(resolver.chercheurs(r.encadrantIds(), "encadrants"));
        }
        if (r.dateSoutenance() != null) {
            m.setDateSoutenance(r.dateSoutenance());
            if (r.anneeSoutenance() == null) {
                m.setAnneeSoutenance(r.dateSoutenance().getYear());
                m.setAnneeReference(r.dateSoutenance().getYear());
            }
        }
        if (Saisie.renseigne(r.mention())) m.setMention(r.mention().trim());

        if (m.getAnneeSoutenance() != null && m.getAnneePremiereInscription() != null
                && m.getAnneeSoutenance() < m.getAnneePremiereInscription()) {
            throw new IllegalArgumentException(
                    "L'année de soutenance précède l'année de première inscription.");
        }
    }
}