package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.CadreAdminDto;
import org.projetweb.projetweb.dto.MembreDtos.CadreRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.CadreEquivalent;
import org.projetweb.projetweb.repository.CadreEquivalentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class CadreEquivalentService {

    private final CadreEquivalentRepository repository;
    private final ReferentielResolver resolver;
    private final CinService cinService;
    private final MembreMapper mapper;
    private final WorkflowService workflow;
    private final AuditService audit;

    private void journal(ActionAudit action, CadreEquivalent c, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.CADRE, c.getId(),
                (c.getPrenom() + " " + c.getNom()).trim()).avant(avant).apres(apres));
    }

    @Transactional(readOnly = true)
    public List<CadreAdminDto> lister(String q) {
        return repository.findAll().stream()
                .filter(c -> Saisie.correspond(q, c.getNom(), c.getPrenom()))
                .sorted(Comparator.comparing((CadreEquivalent c) -> c.getNom(), String.CASE_INSENSITIVE_ORDER))
                .map(mapper::cadreAdmin)
                .toList();
    }

    @Transactional(readOnly = true)
    public CadreAdminDto obtenir(Long id) {
        return mapper.cadreAdmin(trouver(id));
    }

    public CadreAdminDto creer(CadreRequest r) {
        CadreEquivalent c = new CadreEquivalent();
        appliquer(c, r, true);
        CadreEquivalent cree = repository.save(c);
        CadreAdminDto dto = mapper.cadreAdmin(cree);
        journal(ActionAudit.CREATION, cree, null, dto);
        return dto;
    }

    public CadreAdminDto modifier(Long id, CadreRequest r) {
        CadreEquivalent c = trouver(id);
        CadreAdminDto avant = mapper.cadreAdmin(c);
        workflow.preparerModification(c);          // <-- AJOUTER
        appliquer(c, r, false);
        CadreEquivalent modifie = repository.save(c);
        CadreAdminDto dto = mapper.cadreAdmin(modifie);
        journal(ActionAudit.MODIFICATION, modifie, avant, dto);
        return dto;
    }

    public void supprimer(Long id) {
        CadreEquivalent supprime = trouver(id);
        CadreAdminDto avant = mapper.cadreAdmin(supprime);
        repository.delete(supprime);
        repository.flush();
        journal(ActionAudit.SUPPRESSION, supprime, avant, null);
    }

    private CadreEquivalent trouver(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cadre équivalent", id));
    }

    private void appliquer(CadreEquivalent c, CadreRequest r, boolean creation) {
        if (creation) {
            Saisie.exiger(r.nom(), "Le nom");
            Saisie.exiger(r.prenom(), "Le prénom");
            Saisie.exiger(r.cin(), "Le CIN");
            Saisie.exiger(r.grade(), "Le grade");
        }

        if (Saisie.renseigne(r.nom())) c.setNom(r.nom().trim());
        if (Saisie.renseigne(r.prenom())) c.setPrenom(r.prenom().trim());
        if (Saisie.renseigne(r.cin())) c.setCin(cinService.valider(r.cin(), c.getCinHash()));
        if (r.etablissementId() != null) c.setEtablissement(resolver.etablissement(r.etablissementId()));
        if (Saisie.renseigne(r.grade())) c.setGrade(r.grade().trim());
        if (r.dateEntree() != null) c.setDateEntree(r.dateEntree());
        if (r.dateSortie() != null) c.setDateSortie(r.dateSortie());
        if (Saisie.renseigne(r.photoUrl())) c.setPhotoUrl(r.photoUrl().trim());

        if (c.getDateEntree() != null && c.getDateSortie() != null
                && c.getDateSortie().isBefore(c.getDateEntree())) {
            throw new IllegalArgumentException("La date de sortie précède la date d'entrée.");
        }
    }
}