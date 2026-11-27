package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.HabilitationDto;
import org.projetweb.projetweb.dto.MembreDtos.HabilitationRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Habilitation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.HabilitationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class HabilitationService {

    private final HabilitationRepository repository;
    private final ChercheurRepository chercheurRepository;
    private final WorkflowService workflow;
    private final FormulaireMapper mapper;

    @Transactional(readOnly = true)
    public List<HabilitationDto> lister(String q) {
        return repository.findAll().stream()
                .filter(h -> Saisie.correspond(q, h.getTitre()))
                .sorted(Comparator.comparing((Habilitation h) -> h.getId()))
                .map(mapper::habilitation)
                .toList();
    }

    @Transactional(readOnly = true)
    public HabilitationDto obtenir(Long id) {
        return mapper.habilitation(trouver(id));
    }

    public HabilitationDto creer(HabilitationRequest r) {
        Saisie.exiger(r.titre(), "Le titre");
        if (r.titulaireId() == null) {
            throw new IllegalArgumentException("Le titulaire est obligatoire.");
        }
        Habilitation h = new Habilitation();
        appliquer(h, r);
        return mapper.habilitation(repository.save(h));
    }

    public HabilitationDto modifier(Long id, HabilitationRequest r) {
        Habilitation h = trouver(id);
        workflow.preparerModification(h);
        appliquer(h, r);
        return mapper.habilitation(repository.save(h));
    }

    public void supprimer(Long id) {
        repository.delete(trouver(id));
        repository.flush();
    }

    private Habilitation trouver(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Habilitation", id));
    }

    private Chercheur chercheur(Long id) {
        return chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));
    }

    private void appliquer(Habilitation h, HabilitationRequest r) {
        if (Saisie.renseigne(r.titre())) h.setTitre(r.titre().trim());
        if (r.titulaireId() != null) h.setTitulaire(chercheur(r.titulaireId()));
        if (r.anneeSoutenance() != null) {
            h.setAnneeSoutenance(r.anneeSoutenance());
            h.setAnneeReference(r.anneeSoutenance());
        }
        if (r.encadreurId() != null) h.setEncadreur(chercheur(r.encadreurId()));
        if (r.nature() != null) h.setNature(r.nature());
    }
}