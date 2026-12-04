package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.MasterienAdminDto;
import org.projetweb.projetweb.dto.MembreDtos.MasterienPublicDto;
import org.projetweb.projetweb.dto.MembreDtos.MasterienRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Masterien;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.repository.MasterienRepository;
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
public class MasterienService {

    private final MasterienRepository repository;
    private final ReferentielResolver resolver;
    private final CinService cinService;
    private final MembreMapper mapper;
    private final WorkflowService workflow;
    private final AuditService audit;

    private void journal(ActionAudit action, Masterien m, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.MASTERIEN, m.getId(),
                (m.getPrenom() + " " + m.getNom()).trim()).avant(avant).apres(apres));
    }

    // ─── Admin ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<MasterienAdminDto> lister(String q) {
        return repository.findAll().stream()
                .filter(m -> Saisie.correspond(q, m.getNom(), m.getPrenom()))
                .sorted(Comparator.comparing((Masterien m) -> m.getNom(), String.CASE_INSENSITIVE_ORDER))
                .map(mapper::masterienAdmin)
                .toList();
    }

    @Transactional(readOnly = true)
    public MasterienAdminDto obtenir(Long id) {
        return mapper.masterienAdmin(trouver(id));
    }

    public MasterienAdminDto creer(MasterienRequest r) {
        Masterien m = new Masterien();
        appliquer(m, r, true);
        Masterien cree = repository.save(m);
        MasterienAdminDto dto = mapper.masterienAdmin(cree);
        journal(ActionAudit.CREATION, cree, null, dto);
        return dto;
    }

    public MasterienAdminDto modifier(Long id, MasterienRequest r) {
        Masterien m = trouver(id);
        MasterienAdminDto avant = mapper.masterienAdmin(m);
        workflow.preparerModification(m);          // <-- AJOUTER
        appliquer(m, r, false);
        Masterien modifie = repository.save(m);
        MasterienAdminDto dto = mapper.masterienAdmin(modifie);
        journal(ActionAudit.MODIFICATION, modifie, avant, dto);
        return dto;
    }

    public void supprimer(Long id) {
        Masterien supprime = trouver(id);
        MasterienAdminDto avant = mapper.masterienAdmin(supprime);
        repository.delete(supprime);
        repository.flush();
        journal(ActionAudit.SUPPRESSION, supprime, avant, null);
    }

    // ─── Chercheur connecte (encadrant) ────────────────────────────────────

    @Transactional(readOnly = true)
    public List<MasterienPublicDto> listerPourChercheur(Chercheur c) {
        return repository.findByEncadrants_Id(c.getId()).stream()
                .map(mapper::masterienPublic)
                .toList();
    }

    public MasterienPublicDto creerPourChercheur(Chercheur c, MasterienRequest r) {
        LinkedHashSet<Long> ids = new LinkedHashSet<>();
        if (r.encadrantIds() != null) ids.addAll(r.encadrantIds());
        ids.add(c.getId());

        Masterien m = new Masterien();
        appliquer(m, r.avecEncadrants(new ArrayList<>(ids)), true);
        Masterien cree = repository.save(m);
        journal(ActionAudit.CREATION, cree, null, mapper.masterienAdmin(cree));
        return mapper.masterienPublic(cree);
    }

    public MasterienPublicDto modifierPourChercheur(Chercheur c, Long id, MasterienRequest r) {
        Masterien m = trouver(id);
        boolean encadre = m.getEncadrants().stream().anyMatch(x -> x.getId().equals(c.getId()));
        if (!encadre) {
            throw new AccessDeniedException("Cet étudiant n'est pas encadré par vous.");
        }
        Object avant = mapper.masterienAdmin(m);
        workflow.preparerModification(m);          // <-- AJOUTER
        appliquer(m, r.avecEncadrants(null), false);
        Masterien modifie = repository.save(m);
        journal(ActionAudit.MODIFICATION, modifie, avant, mapper.masterienAdmin(modifie));
        return mapper.masterienPublic(modifie);
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    private Masterien trouver(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Masterien", id));
    }

    private void appliquer(Masterien m, MasterienRequest r, boolean creation) {
        if (creation) {
            Saisie.exiger(r.nom(), "Le nom");
            Saisie.exiger(r.prenom(), "Le prénom");
            Saisie.exiger(r.cin(), "Le CIN");
            Saisie.exiger(r.sujetMemoire(), "Le sujet de mémoire");
            if (r.encadrantIds() == null || r.encadrantIds().isEmpty()) {
                throw new IllegalArgumentException("Au moins un encadrant est requis.");
            }
        }

        if (Saisie.renseigne(r.nom())) m.setNom(r.nom().trim());
        if (Saisie.renseigne(r.prenom())) m.setPrenom(r.prenom().trim());
        if (Saisie.renseigne(r.cin())) m.setCin(cinService.valider(r.cin(), m.getCinHash()));
        if (r.etablissementId() != null) m.setEtablissement(resolver.etablissement(r.etablissementId()));
        if (Saisie.renseigne(r.sujetMemoire())) m.setSujetMemoire(r.sujetMemoire().trim());
        if (r.encadrantIds() != null && !r.encadrantIds().isEmpty()) {
            m.setEncadrants(resolver.chercheurs(r.encadrantIds(), "encadrants"));
        }
        if (Saisie.renseigne(r.promotion())) m.setPromotion(r.promotion().trim());
        if (r.anneePremiereInscription() != null) {
            if (r.anneePremiereInscription() > Year.now().getValue()) {
                throw new IllegalArgumentException(
                        "L'année de première inscription ne peut pas être dans le futur.");
            }
            m.setAnneePremiereInscription(r.anneePremiereInscription());
        }
        if (r.statut() != null) m.setStatut(r.statut());
        if (r.dateSoutenance() != null) m.setDateSoutenance(r.dateSoutenance());
        if (Saisie.renseigne(r.mention())) m.setMention(r.mention().trim());
        if (r.axeId() != null) m.setAxe(resolver.axe(r.axeId()));
        if (Saisie.renseigne(r.photoUrl())) m.setPhotoUrl(r.photoUrl().trim());

        if (m.getStatut() == StatutMasterien.DIPLOME && m.getDateSoutenance() == null) {
            throw new IllegalArgumentException(
                    "La date de soutenance est obligatoire pour un étudiant diplômé.");
        }
    }
}