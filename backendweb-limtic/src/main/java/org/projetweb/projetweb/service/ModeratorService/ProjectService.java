
package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.ModeratorModel.ProjetMembre;
import org.projetweb.projetweb.model.ModeratorModel.ProjetPartenaire;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;

    private final AuditService audit;

    private final ChercheurRepository chercheurs;

    private final DoctorantRepository doctorants;

    /** Image du projet, enregistrée comme les images des actualités (servie par GET /api/fichiers/{nom}). */
    private final org.projetweb.projetweb.service.site.FichierSiteService fichiers;

    public ProjectService(ProjectRepository projectRepository, AuditService audit,
                          ChercheurRepository chercheurs, DoctorantRepository doctorants) {
        this(projectRepository, audit, chercheurs, doctorants, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ProjectService(ProjectRepository projectRepository, AuditService audit,
                          ChercheurRepository chercheurs, DoctorantRepository doctorants,
                          org.projetweb.projetweb.service.site.FichierSiteService fichiers) {
        this.projectRepository = projectRepository;
        this.audit = audit;
        this.chercheurs = chercheurs;
        this.doctorants = doctorants;
        this.fichiers = fichiers;
    }

    /** Image du projet (JPEG, PNG ou WebP, 5 Mo au plus) ; l'ancienne est supprimée une fois la nouvelle en place. */
    @Transactional
    public Project enregistrerImage(Long id, org.springframework.web.multipart.MultipartFile image) {
        Project p = trouver(id);
        java.util.Map<String, Object> avant = etat(p);
        String url = fichiers.enregistrer(image, NewsService.IMAGES, 5 * org.projetweb.projetweb.service.site.FichierSiteService.MO, "Image");
        fichiers.supprimerSiAnnulation(url);
        if (p.getImageUrl() != null && !p.getImageUrl().equals(url)) fichiers.supprimerApresValidation(p.getImageUrl());
        p.setImageUrl(url);
        Project modifie = projectRepository.save(p);
        journal(ActionAudit.MODIFICATION, modifie, avant, etat(modifie));
        return modifie;
    }

    /** État journalisé d'un projet (champs du formulaire). */
    static java.util.Map<String, Object> etat(Project p) {
        return DonneesAudit.etat("title", p.getTitle(), "description", p.getDescription(), "startDate", p.getStartDate(),
                "endDate", p.getEndDate(), "featured", p.isFeatured(), "imageUrl", p.getImageUrl(),
                "technologies", p.getTechnologies(), "projectUrl", p.getProjectUrl(), "coordinator", p.getCoordinator(),
                "type", p.getType(), "funder", p.getFunder(), "researchAxis", p.getResearchAxis(),
                "acronyme", p.getAcronyme(), "programme", p.getProgramme(), "budget", p.getBudget(),
                "coordinateurId", p.getCoordinateurId(), "partenaires", p.getPartenaires().stream()
                        .map(x -> x.getEtablissement() + (x.getPays() == null ? "" : " (" + x.getPays() + ")")).toList(),
                "membres", p.getMembres().stream().map(m -> m.getPrenom() + " " + m.getNom()).toList(),
                "statutValidation", p.getStatutValidation());
    }

    private void journal(ActionAudit action, Project p, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.PROJET, p.getId(), p.getTitle()).avant(avant).apres(apres));
    }

    /**
     * Création. Un projet créé par l'administration ou la direction est publié tout de suite ; créé par un
     * chercheur, il est soumis à la validation de l'administration et ne peut pas être mis en avant.
     */
    @Transactional
    public Project create(ProjectDto dto, Compte auteur) {
        Project project = new Project();
        project.setAuteurId(auteur == null ? null : auteur.getId());

        appliquer(project, dto);
        if (ProprieteContenuService.estStaff(auteur)) {
            project.setStatutValidation(StatutValidation.VALIDE);
        } else {
            project.setStatutValidation(StatutValidation.SOUMIS);
            project.setFeatured(false);
        }

        Project cree = projectRepository.save(project);
        journal(ActionAudit.CREATION, cree, null, etat(cree));
        return cree;
    }

    /**
     * Modification. Par un chercheur : le projet repasse à la validation de l'administration (il quitte le site
     * public jusqu'à la nouvelle validation) et sa mise en avant sur l'accueil reste celle choisie par l'administration.
     */
    @Transactional
    public Project update(Long id, ProjectDto dto, Compte acteur) {
        Project project = trouver(id);
        java.util.Map<String, Object> avant = etat(project);
        boolean featured = project.isFeatured();

        appliquer(project, dto);
        if (!ProprieteContenuService.estStaff(acteur)) {
            project.setFeatured(featured);
            project.setStatutValidation(StatutValidation.SOUMIS);
            project.setMotifRejet(null);
        }

        Project modifie = projectRepository.save(project);
        journal(ActionAudit.MODIFICATION, modifie, avant, etat(modifie));
        return modifie;
    }

    /**
     * Champs du formulaire (logique d'origine conservée) et modèle complet (BUG-21) : dates cohérentes, budget
     * positif, partenaires nommés, équipe et coordinateur désignés par leur fiche (nom repris de la fiche).
     */
    void appliquer(Project project, ProjectDto dto) {
        if (dto.getTitle() == null || dto.getTitle().isBlank()) throw new IllegalArgumentException("L’intitulé du projet est obligatoire.");
        if (dto.getStartDate() != null && dto.getEndDate() != null && dto.getEndDate().isBefore(dto.getStartDate())) {
            throw new IllegalArgumentException("La date de fin du projet précède la date de début.");
        }
        if (dto.getBudget() != null && dto.getBudget().signum() < 0) throw new IllegalArgumentException("Le budget ne peut pas être négatif.");

        project.setTitle(dto.getTitle().trim());
        project.setDescription(dto.getDescription());
        project.setStartDate(dto.getStartDate());
        project.setEndDate(dto.getEndDate());
        project.setFeatured(dto.isFeatured());
        // null : image inchangée (une nouvelle image arrive par POST /{id}/image) ; chaîne vide : image retirée.
        if (dto.getImageUrl() != null) project.setImageUrl(dto.getImageUrl().isBlank() ? null : dto.getImageUrl().trim());
        project.setTechnologies(dto.getTechnologies());
        project.setProjectUrl(dto.getProjectUrl());

        // Champs F17
        project.setCoordinator(dto.getCoordinator());
        project.setType(dto.getType());
        project.setFunder(dto.getFunder());
        project.setResearchAxis(dto.getResearchAxis());

        project.setAcronyme(vide(dto.getAcronyme()));
        project.setProgramme(vide(dto.getProgramme()));
        project.setReferenceConvention(vide(dto.getReferenceConvention()));
        project.setBudget(dto.getBudget() == null ? null : dto.getBudget().setScale(3, java.math.RoundingMode.HALF_UP));
        project.setCoordinateurId(dto.getCoordinateurId());
        if (dto.getCoordinateurId() != null) {
            var c = chercheurs.findById(dto.getCoordinateurId())
                    .orElseThrow(() -> new IllegalArgumentException("Coordinateur inconnu : fiche " + dto.getCoordinateurId() + "."));
            if (c.getCompte() != null) project.setCoordinator((c.getCompte().getPrenom() + " " + c.getCompte().getNom()).trim());
        }

        List<ProjetPartenaire> partenaires = new ArrayList<>();
        for (ProjetPartenaire x : dto.getPartenaires() == null ? List.<ProjetPartenaire>of() : dto.getPartenaires()) {
            if (x == null) continue;
            if (x.getEtablissement() == null || x.getEtablissement().isBlank()) {
                throw new IllegalArgumentException("Indiquez l’établissement de chaque partenaire.");
            }
            String role = x.getRole() == null || x.getRole().isBlank() ? "PARTENAIRE" : x.getRole().trim().toUpperCase(Locale.ROOT);
            if (!role.equals("PARTENAIRE") && !role.equals("COORDINATEUR")) throw new IllegalArgumentException("Rôle de partenaire inconnu : " + x.getRole());
            partenaires.add(new ProjetPartenaire(x.getEtablissement().trim(), vide(x.getPays()), role));
        }
        project.getPartenaires().clear();
        project.getPartenaires().addAll(partenaires);

        List<ProjetMembre> membres = new ArrayList<>();
        Set<String> vus = new HashSet<>();
        for (ProjetMembre m : dto.getMembres() == null ? List.<ProjetMembre>of() : dto.getMembres()) {
            if (m == null || m.getRefId() == null) throw new IllegalArgumentException("Chaque membre de l’équipe doit désigner une fiche.");
            String type = m.getType() == null ? "CHERCHEUR" : m.getType().trim().toUpperCase(Locale.ROOT);
            if (!vus.add(type + m.getRefId())) continue;
            switch (type) {
                case "CHERCHEUR" -> {
                    var c = chercheurs.findById(m.getRefId())
                            .orElseThrow(() -> new IllegalArgumentException("Chercheur inconnu : fiche " + m.getRefId() + "."));
                    membres.add(new ProjetMembre(type, c.getId(), c.getCompte() == null ? null : c.getCompte().getPrenom(),
                            c.getCompte() == null ? null : c.getCompte().getNom(), vide(m.getRole())));
                }
                case "DOCTORANT" -> {
                    var d = doctorants.findById(m.getRefId())
                            .orElseThrow(() -> new IllegalArgumentException("Doctorant inconnu : fiche " + m.getRefId() + "."));
                    membres.add(new ProjetMembre(type, d.getId(), d.getPrenom(), d.getNom(), vide(m.getRole())));
                }
                default -> throw new IllegalArgumentException("Type de membre inconnu : " + m.getType());
            }
        }
        project.getMembres().clear();
        project.getMembres().addAll(membres);
    }

    private static String vide(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    @Transactional
    public void delete(Long id) {
        Project p = projectRepository.findById(id).orElse(null);
        projectRepository.deleteById(id);
        if (p != null) journal(ActionAudit.SUPPRESSION, p, etat(p), null);
    }

    /** Validation par l'administration : le projet est publié. */
    @Transactional
    public Project valider(Long id) {
        Project p = trouver(id);
        if (p.estPublie()) throw new IllegalArgumentException("Ce projet est déjà validé.");
        p.setStatutValidation(StatutValidation.VALIDE);
        p.setMotifRejet(null);
        Project valide = projectRepository.save(p);
        journal(ActionAudit.VALIDATION, valide, null, etat(valide));
        return valide;
    }

    /** Rejet par l'administration : le projet repasse en brouillon, avec le motif communiqué à son auteur. */
    @Transactional
    public Project rejeter(Long id, String motif) {
        if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Indiquez le motif du rejet.");
        if (motif.trim().length() > 500) throw new IllegalArgumentException("Le motif du rejet ne doit pas dépasser 500 caractères.");
        Project p = trouver(id);
        if (p.getStatutValidation() != StatutValidation.SOUMIS) throw new IllegalArgumentException("Seul un projet en attente de validation peut être rejeté.");
        p.setStatutValidation(StatutValidation.BROUILLON);
        p.setMotifRejet(motif.trim());
        Project rejete = projectRepository.save(p);
        journal(ActionAudit.REJET, rejete, null, java.util.Map.of("motif", rejete.getMotifRejet()));
        return rejete;
    }

    public Project trouver(Long id) {
        return projectRepository.findById(id)
                .orElseThrow(() -> new org.projetweb.projetweb.exception.ResourceNotFoundException("Projet introuvable : " + id + "."));
    }

    /** Projets publiés (site public). */
    public List<Project> findAll() {
        return projectRepository.findAll().stream().filter(Project::estPublie).toList();
    }

    /** Projets publiés mis en avant sur l'accueil. */
    public List<Project> findFeatured() {
        return projectRepository.findByFeaturedTrue().stream().filter(Project::estPublie).toList();
    }

    /** Tous les projets, y compris ceux en attente de validation ou rejetés (espace membres). */
    public List<Project> findAllGestion() {
        return projectRepository.findAll();
    }
}
