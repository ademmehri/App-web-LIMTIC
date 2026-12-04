package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantAdminDto;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantPublicDto;
import org.projetweb.projetweb.dto.MembreDtos.DoctorantRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Doctorant;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Year;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class DoctorantService {

    private final DoctorantRepository repository;
    private final ReferentielResolver resolver;
    private final CinService cinService;
    private final MembreMapper mapper;
    private final WorkflowService workflow;
    private final AuditService audit;

    private void journal(ActionAudit action, Doctorant d, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.DOCTORANT, d.getId(),
                (d.getPrenom() + " " + d.getNom()).trim()).avant(avant).apres(apres));
    }

    // ─── Admin ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<DoctorantAdminDto> lister(String q) {
        return repository.findAll().stream()
                .filter(d -> Saisie.correspond(q, d.getNom(), d.getPrenom()))
                .sorted(Comparator.comparing((Doctorant d) -> d.getNom(), String.CASE_INSENSITIVE_ORDER))
                .map(mapper::doctorantAdmin)
                .toList();
    }

    @Transactional(readOnly = true)
    public DoctorantAdminDto obtenir(Long id) {
        return mapper.doctorantAdmin(trouver(id));
    }

    public DoctorantAdminDto creer(DoctorantRequest r) {
        Doctorant d = new Doctorant();
        appliquer(d, r, true);
        Doctorant cree = repository.save(d);
        DoctorantAdminDto dto = mapper.doctorantAdmin(cree);
        journal(ActionAudit.CREATION, cree, null, dto);
        return dto;
    }

    public DoctorantAdminDto modifier(Long id, DoctorantRequest r) {
        Doctorant d = trouver(id);
        DoctorantAdminDto avant = mapper.doctorantAdmin(d);
        workflow.preparerModification(d);          // <-- AJOUTER
        appliquer(d, r, false);
        Doctorant modifie = repository.save(d);
        DoctorantAdminDto dto = mapper.doctorantAdmin(modifie);
        journal(ActionAudit.MODIFICATION, modifie, avant, dto);
        return dto;
    }

    public void supprimer(Long id) {
        Doctorant supprime = trouver(id);
        DoctorantAdminDto avant = mapper.doctorantAdmin(supprime);
        repository.delete(supprime);
        repository.flush();
        journal(ActionAudit.SUPPRESSION, supprime, avant, null);
    }

    // ─── Chercheur connecte (directeur de these) ───────────────────────────

    @Transactional(readOnly = true)
    public List<DoctorantPublicDto> listerPourChercheur(Chercheur c) {
        return repository.findByDirecteurs_Id(c.getId()).stream()
                .map(mapper::doctorantPublic)
                .toList();
    }

    public DoctorantPublicDto creerPourChercheur(Chercheur c, DoctorantRequest r) {
        LinkedHashSet<Long> ids = new LinkedHashSet<>();
        if (r.directeurIds() != null) ids.addAll(r.directeurIds());
        ids.add(c.getId()); // le chercheur est toujours directeur de ses doctorants

        Doctorant d = new Doctorant();
        appliquer(d, r.avecDirecteurs(new ArrayList<>(ids)), true);
        Doctorant cree = repository.save(d);
        journal(ActionAudit.CREATION, cree, null, mapper.doctorantAdmin(cree));
        return mapper.doctorantPublic(cree);
    }

    public DoctorantPublicDto modifierPourChercheur(Chercheur c, Long id, DoctorantRequest r) {
        Doctorant d = trouver(id);
        boolean encadre = d.getDirecteurs().stream().anyMatch(x -> x.getId().equals(c.getId()));
        if (!encadre) {
            throw new AccessDeniedException("Ce doctorant n'est pas encadré par vous.");
        }
        Object avant = mapper.doctorantAdmin(d);
        workflow.preparerModification(d);          // <-- AJOUTER
        appliquer(d, r.avecDirecteurs(null), false);
        Doctorant modifie = repository.save(d);
        journal(ActionAudit.MODIFICATION, modifie, avant, mapper.doctorantAdmin(modifie));
        return mapper.doctorantPublic(modifie);
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    private Doctorant trouver(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Doctorant", id));
    }

    private void appliquer(Doctorant d, DoctorantRequest r, boolean creation) {
        if (creation) {
            Saisie.exiger(r.nom(), "Le nom");
            Saisie.exiger(r.prenom(), "Le prénom");
            Saisie.exiger(r.cin(), "Le CIN");
            Saisie.exiger(r.sujetThese(), "Le sujet de thèse");
            if (r.directeurIds() == null || r.directeurIds().isEmpty()) {
                throw new IllegalArgumentException("Au moins un directeur de thèse est requis.");
            }
        }

        if (Saisie.renseigne(r.nom())) d.setNom(r.nom().trim());
        if (Saisie.renseigne(r.prenom())) d.setPrenom(r.prenom().trim());
        if (Saisie.renseigne(r.cin())) d.setCin(cinService.valider(r.cin(), d.getCinHash()));
        if (r.etablissementId() != null) d.setEtablissement(resolver.etablissement(r.etablissementId()));
        if (Saisie.renseigne(r.sujetThese())) d.setSujetThese(r.sujetThese().trim());
        if (r.directeurIds() != null && !r.directeurIds().isEmpty()) {
            d.setDirecteurs(resolver.chercheurs(r.directeurIds(), "directeurs de thèse"));
        }
        if (r.dateInscription() != null) d.setDateInscription(r.dateInscription());
        if (r.anneePremiereInscription() != null) {
            if (r.anneePremiereInscription() > Year.now().getValue()) {
                throw new IllegalArgumentException(
                        "L'année de première inscription ne peut pas être dans le futur.");
            }
            d.setAnneePremiereInscription(r.anneePremiereInscription());
        }
        if (r.statut() != null) d.setStatut(r.statut());
        if (r.dateSoutenance() != null) d.setDateSoutenance(r.dateSoutenance());
        if (Saisie.renseigne(r.mention())) d.setMention(r.mention().trim());
        if (r.axeId() != null) d.setAxe(resolver.axe(r.axeId()));
        if (Saisie.renseigne(r.photoUrl())) d.setPhotoUrl(r.photoUrl().trim());

        if (d.getStatut() == StatutDoctorant.SOUTENU && d.getDateSoutenance() == null) {
            throw new IllegalArgumentException(
                    "La date de soutenance est obligatoire pour un doctorant soutenu.");
        }
    }
}