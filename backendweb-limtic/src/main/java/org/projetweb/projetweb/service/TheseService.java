package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.TheseDto;
import org.projetweb.projetweb.dto.MembreDtos.TheseRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.These;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.TheseRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class TheseService {

    private final TheseRepository repository;
    private final DoctorantRepository doctorantRepository;
    private final ReferentielResolver resolver;
    private final ReutilisationService reutilisation;
    private final WorkflowService workflow;
    private final FormulaireMapper mapper;

    @Transactional(readOnly = true)
    public List<TheseDto> lister(String q) {
        return repository.findAll().stream()
                .filter(t -> Saisie.correspond(q, t.getTitre(), t.getSujet(),
                        t.getDoctorant() != null ? t.getDoctorant().getNom() : null))
                .sorted(Comparator.comparing((These t) -> t.getId()))
                .map(mapper::these)
                .toList();
    }

    @Transactional(readOnly = true)
    public TheseDto obtenir(Long id) {
        return mapper.these(trouver(id));
    }

    public TheseDto creer(TheseRequest r) {
        if (r.doctorantId() == null) {
            throw new IllegalArgumentException("Le doctorant est obligatoire.");
        }
        Doctorant d = doctorantRepository.findById(r.doctorantId())
                .orElseThrow(() -> new ResourceNotFoundException("Doctorant", r.doctorantId()));
        if (repository.existsByDoctorantId(d.getId())) {
            throw new IllegalArgumentException("Une thèse existe déjà pour ce doctorant.");
        }
        These t = new These();
        reutilisation.preRemplirThese(t, d);
        appliquer(t, r);
        return mapper.these(repository.save(t));
    }

    public TheseDto modifier(Long id, TheseRequest r) {
        These t = trouver(id);
        workflow.preparerModification(t);
        appliquer(t, r);
        return mapper.these(repository.save(t));
    }

    public void supprimer(Long id) {
        repository.delete(trouver(id));
        repository.flush();
    }

    // ─── Chercheur connecte : completer les theses qu'il encadre ───────────

    @Transactional(readOnly = true)
    public List<TheseDto> listerPourChercheur(Chercheur c) {
        return repository.findByEncadrants_Id(c.getId()).stream().map(mapper::these).toList();
    }

    public TheseDto completerPourChercheur(Chercheur c, Long id, TheseRequest r) {
        These t = trouver(id);
        boolean encadre = t.getEncadrants().stream().anyMatch(x -> x.getId().equals(c.getId()));
        if (!encadre) {
            throw new AccessDeniedException("Cette thèse n'est pas encadrée par vous.");
        }
        workflow.preparerModification(t);
        appliquer(t, new TheseRequest(r.titre(), r.anneeSoutenance(), r.anneePremiereInscription(),
                r.sujet(), null, null, r.dateSoutenance(), r.mention()));
        return mapper.these(repository.save(t));
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    private These trouver(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("These", id));
    }

    private void appliquer(These t, TheseRequest r) {
        if (Saisie.renseigne(r.titre())) t.setTitre(r.titre().trim());
        if (r.anneeSoutenance() != null) {
            t.setAnneeSoutenance(r.anneeSoutenance());
            t.setAnneeReference(r.anneeSoutenance());
        }
        if (r.anneePremiereInscription() != null) t.setAnneePremiereInscription(r.anneePremiereInscription());
        if (Saisie.renseigne(r.sujet())) t.setSujet(r.sujet().trim());
        if (r.encadrantIds() != null && !r.encadrantIds().isEmpty()) {
            t.setEncadrants(resolver.chercheurs(r.encadrantIds(), "encadrants"));
        }
        if (r.dateSoutenance() != null) {
            t.setDateSoutenance(r.dateSoutenance());
            if (r.anneeSoutenance() == null) {
                t.setAnneeSoutenance(r.dateSoutenance().getYear());
                t.setAnneeReference(r.dateSoutenance().getYear());
            }
        }
        if (Saisie.renseigne(r.mention())) t.setMention(r.mention().trim());

        if (t.getAnneeSoutenance() != null && t.getAnneePremiereInscription() != null
                && t.getAnneeSoutenance() < t.getAnneePremiereInscription()) {
            throw new IllegalArgumentException(
                    "L'année de soutenance précède l'année de première inscription.");
        }
    }
}