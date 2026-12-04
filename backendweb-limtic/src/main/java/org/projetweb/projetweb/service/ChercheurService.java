package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ChercheurDtos.CreationChercheurRequest;
import org.projetweb.projetweb.dto.ChercheurDtos.ModificationChercheurRequest;
import org.projetweb.projetweb.dto.MembreDtos.ModificationMaFicheRequest;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.exception.DomaineIntrouvableException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.enums.CategorieMembre;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.EtablissementRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class ChercheurService {

    private final ChercheurRepository chercheurRepository;
    private final DomaineRepository domaineRepository;
    private final CompteRepository compteRepository;
    private final EtablissementRepository etablissementRepository;
    private final PasswordEncoder passwordEncoder;
    private final CinService cinService;
    private final WorkflowService workflow;
    private final AuditService audit;

    /** État journalisé d'une fiche chercheur (CIN masqué par le journal). */
    static java.util.Map<String, Object> etat(Chercheur c) {
        Compte compte = c.getCompte();
        return DonneesAudit.etat(
                "nom", compte == null ? null : compte.getNom(), "prenom", compte == null ? null : compte.getPrenom(),
                "email", compte == null ? null : compte.getEmail(), "telephone", c.getTelephone(),
                "institution", c.getInstitution(), "grade", c.getGrade(), "specialite", c.getSpecialite(),
                "bureau", c.getBureau(), "orcid", c.getOrcid(), "googleScholarUrl", c.getGoogleScholarUrl(),
                "researchGateUrl", c.getResearchGateUrl(), "linkedinUrl", c.getLinkedinUrl(),
                "biographie", c.getBiographie(), "photoUrl", c.getPhotoUrl(), "statut", c.getStatut(),
                "categorie", c.getCategorie(), "dateEntree", c.getDateEntree(), "dateSortie", c.getDateSortie(),
                "etablissement", c.getEtablissement() == null ? null : c.getEtablissement().getNom(),
                "axes", c.getDomaines() == null ? null : c.getDomaines().stream().map(Domaine::getNom).toList(),
                "directeur", c.getDirecteur(), "cin", c.getCin());
    }

    private void journal(ActionAudit action, Chercheur c, Object avant, Object apres) {
        Compte compte = c.getCompte();
        String libelle = compte == null ? "Chercheur " + c.getId() : (compte.getPrenom() + " " + compte.getNom()).trim();
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.CHERCHEUR, c.getId(), libelle).avant(avant).apres(apres));
    }

    /** Champs optionnels du profil, communs a la creation et a la modification. */
    private record Profil(
            String grade, String specialite, String bureau, String orcid,
            String googleScholarUrl, String researchGateUrl, String linkedinUrl,
            String biographie, String photoUrl, StatutChercheur statut,
            CategorieMembre categorie, LocalDate dateEntree, LocalDate dateSortie,
            Long etablissementId, String cin, Boolean directeur, String motDuDirecteur) {}

    // ─── Créer chercheur + compte ──────────────────────────────────────────

    @Transactional
    public Chercheur creerChercheur(CreationChercheurRequest request) {

        if (chercheurRepository.existsByTelephone(request.getTelephone())) {
            throw new IllegalArgumentException("Le téléphone " +
                    request.getTelephone() + " est déjà utilisé.");
        }
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException("Email déjà utilisé : " + request.getEmail());
        }

        List<Domaine> domaines = domaineRepository.findAllById(request.getDomaineIds());

        if (domaines.size() != request.getDomaineIds().size()) {
            List<Long> idsValides = domaines.stream().map(Domaine::getId).toList();
            List<Long> idsInvalides = request.getDomaineIds().stream()
                    .filter(id -> !idsValides.contains(id))
                    .toList();
            throw new DomaineIntrouvableException(idsInvalides);
        }
        if (domaines.isEmpty()) {
            throw new DomaineIntrouvableException(request.getDomaineIds());
        }

        Compte compte = Compte.builder()
                .nom(request.getNom())
                .prenom(request.getPrenom())
                .email(request.getEmail())
                .motDePasse(passwordEncoder.encode(request.getMotDePasse()))
                .role(Role.ROLE_MODERATEUR)
                .actif(true)
                .motDePasseProvisoire(Boolean.TRUE.equals(request.getMotDePasseProvisoire()))
                .build();

        Chercheur chercheur = Chercheur.builder()
                .telephone(request.getTelephone())
                .institution(request.getInstitution())
                .domaines(domaines)
                .compte(compte)
                .build();

        // Validation du profil AVANT toute ecriture en base
        appliquerProfil(chercheur, new Profil(
                request.getGrade(), request.getSpecialite(), request.getBureau(),
                request.getOrcid(), request.getGoogleScholarUrl(), request.getResearchGateUrl(),
                request.getLinkedinUrl(), request.getBiographie(), request.getPhotoUrl(),
                request.getStatut(), request.getCategorie(), request.getDateEntree(),
                request.getDateSortie(), request.getEtablissementId(), request.getCin(),
                request.getDirecteur(), request.getMotDuDirecteur()));

        compteRepository.save(compte);
        Chercheur cree = chercheurRepository.save(chercheur);
        journal(ActionAudit.CREATION, cree, null, etat(cree));
        return cree;
    }

    // ─── Modifier (admin) ──────────────────────────────────────────────────

    @Transactional
    public Chercheur modifierChercheur(Long id, ModificationChercheurRequest request) {
        Chercheur chercheur = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));
        java.util.Map<String, Object> avant = etat(chercheur);
        workflow.preparerModification(chercheur);   // <-- AJOUTER

        Compte compte = chercheur.getCompte();

        if (request.getNom() != null && !request.getNom().isBlank()) {
            compte.setNom(request.getNom());
        }
        if (request.getPrenom() != null && !request.getPrenom().isBlank()) {
            compte.setPrenom(request.getPrenom());
        }
        compteRepository.save(compte);

        if (request.getTelephone() != null && !request.getTelephone().isBlank()) {
            verifierTelephone(chercheur, request.getTelephone());
            chercheur.setTelephone(request.getTelephone());
        }

        if (request.getInstitution() != null && !request.getInstitution().isBlank()) {
            chercheur.setInstitution(request.getInstitution());
        }

        if (request.getDomaineIds() != null && !request.getDomaineIds().isEmpty()) {
            List<Domaine> domaines = domaineRepository.findAllById(request.getDomaineIds());

            if (domaines.size() != request.getDomaineIds().size()) {
                List<Long> idsValides = domaines.stream().map(Domaine::getId).toList();
                List<Long> idsInvalides = request.getDomaineIds().stream()
                        .filter(domaineId -> !idsValides.contains(domaineId))
                        .toList();
                throw new DomaineIntrouvableException(idsInvalides);
            }
            chercheur.setDomaines(domaines);
        }

        appliquerProfil(chercheur, new Profil(
                request.getGrade(), request.getSpecialite(), request.getBureau(),
                request.getOrcid(), request.getGoogleScholarUrl(), request.getResearchGateUrl(),
                request.getLinkedinUrl(), request.getBiographie(), request.getPhotoUrl(),
                request.getStatut(), request.getCategorie(), request.getDateEntree(),
                request.getDateSortie(), request.getEtablissementId(), request.getCin(),
                request.getDirecteur(), request.getMotDuDirecteur()));

        Chercheur modifie = chercheurRepository.save(chercheur);
        journal(ActionAudit.MODIFICATION, modifie, avant, etat(modifie));
        return modifie;
    }

    // ─── I-10 : le chercheur connecte modifie sa propre fiche ──────────────

    public Chercheur trouverParCompte(Compte compte) {
        return chercheurRepository.findByCompteId(compte.getId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Aucune fiche chercheur liée à ce compte."));
    }

    @Transactional
    public Chercheur modifierMaFiche(Compte compte, ModificationMaFicheRequest r) {
        Chercheur c = trouverParCompte(compte);
        java.util.Map<String, Object> avant = etat(c);

        if (notBlank(r.telephone())) {
            verifierTelephone(c, r.telephone());
            c.setTelephone(r.telephone().trim());
        }
        if (notBlank(r.bureau())) c.setBureau(r.bureau().trim());
        if (notBlank(r.specialite())) c.setSpecialite(r.specialite().trim());
        if (notBlank(r.biographie())) c.setBiographie(r.biographie());
        if (notBlank(r.orcid())) c.setOrcid(r.orcid().trim());
        if (notBlank(r.googleScholarUrl())) c.setGoogleScholarUrl(r.googleScholarUrl().trim());
        if (notBlank(r.researchGateUrl())) c.setResearchGateUrl(r.researchGateUrl().trim());
        if (notBlank(r.linkedinUrl())) c.setLinkedinUrl(r.linkedinUrl().trim());
        if (notBlank(r.photoUrl())) c.setPhotoUrl(r.photoUrl().trim());

        Chercheur modifie = chercheurRepository.save(c);
        journal(ActionAudit.MODIFICATION, modifie, avant, etat(modifie));
        return modifie;
    }

    @Transactional
    public void supprimerChercheur(Long id) {
        Chercheur chercheur = chercheurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));

        Compte compte = chercheur.getCompte();
        java.util.Map<String, Object> avant = etat(chercheur);
        chercheurRepository.delete(chercheur);
        journal(ActionAudit.SUPPRESSION, chercheur, avant, null);
        if (compte != null) {
            compteRepository.delete(compte);
        }
    }

    public List<Chercheur> listerChercheurs() {
        return chercheurRepository.findAll();
    }

    public Optional<Chercheur> obtenirChercheur(Long id) {
        return chercheurRepository.findById(id);
    }

    public List<Chercheur> search(String searchTerm) {
        if (searchTerm == null || searchTerm.isBlank()) {
            throw new IllegalArgumentException("Terme de recherche vide.");
        }
        return chercheurRepository.search(searchTerm);
    }

    // ─── Outils internes ───────────────────────────────────────────────────

    private void verifierTelephone(Chercheur c, String nouveau) {
        if (!nouveau.equals(c.getTelephone()) && chercheurRepository.existsByTelephone(nouveau)) {
            throw new IllegalArgumentException("Le téléphone " + nouveau + " est déjà utilisé.");
        }
    }

    private void appliquerProfil(Chercheur c, Profil p) {
        if (notBlank(p.grade())) c.setGrade(p.grade().trim());
        if (notBlank(p.specialite())) c.setSpecialite(p.specialite().trim());
        if (notBlank(p.bureau())) c.setBureau(p.bureau().trim());
        if (notBlank(p.orcid())) c.setOrcid(p.orcid().trim());
        if (notBlank(p.googleScholarUrl())) c.setGoogleScholarUrl(p.googleScholarUrl().trim());
        if (notBlank(p.researchGateUrl())) c.setResearchGateUrl(p.researchGateUrl().trim());
        if (notBlank(p.linkedinUrl())) c.setLinkedinUrl(p.linkedinUrl().trim());
        if (notBlank(p.biographie())) c.setBiographie(p.biographie());
        if (notBlank(p.photoUrl())) c.setPhotoUrl(p.photoUrl().trim());
        if (p.statut() != null) c.setStatut(p.statut());
        if (p.categorie() != null) c.setCategorie(p.categorie());
        if (p.dateEntree() != null) c.setDateEntree(p.dateEntree());
        if (p.dateSortie() != null) c.setDateSortie(p.dateSortie());

        if (c.getDateEntree() != null && c.getDateSortie() != null
                && c.getDateSortie().isBefore(c.getDateEntree())) {
            throw new IllegalArgumentException("La date de sortie précède la date d'entrée.");
        }

        if (p.etablissementId() != null) {
            c.setEtablissement(etablissementRepository.findById(p.etablissementId())
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Etablissement", p.etablissementId())));
        }

        if (notBlank(p.cin())) {
            c.setCin(cinService.valider(p.cin(), c.getCinHash()));
        }

        if (p.directeur() != null) {
            if (Boolean.TRUE.equals(p.directeur())) {
                // un seul directeur : on retire le statut aux autres
                chercheurRepository.findAll().stream()
                        .filter(x -> Boolean.TRUE.equals(x.getDirecteur()))
                        .filter(x -> !Objects.equals(x.getId(), c.getId()))
                        .forEach(x -> {
                            x.setDirecteur(false);
                            chercheurRepository.save(x);
                        });
            }
            c.setDirecteur(p.directeur());
        }
        if (notBlank(p.motDuDirecteur())) c.setMotDuDirecteur(p.motDuDirecteur());
    }

    private boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}