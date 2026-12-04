package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.PublicationDtos.*;
import org.projetweb.projetweb.exception.FichierException;
import org.projetweb.projetweb.exception.PublicationIntrouvableException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PublicationService {

    private final AuditService audit;

    private final PublicationRepository publicationRepository;

    @Value("${application.upload.repertoire:uploads/publications}")
    private String repertoireUpload;
    // ─── Création ─────────────────────────────────────────────────────────────

    @Transactional
    public PublicationResponse creer(PublicationRequest request,
                                     MultipartFile fichierPdf,
                                     Compte compte) {
        // Vérification DOI unique si fourni
        if (StringUtils.hasText(request.getDoi()) &&
                publicationRepository.existsByDoi(request.getDoi())) {
            throw new IllegalArgumentException(
                    "Une publication avec ce DOI existe déjà : " + request.getDoi());
        }

        Publication publication = Publication.builder()
                .titre(request.getTitre())
                .resume(request.getResume())
                .doi(request.getDoi())
                .anneePublication(request.getAnneePublication())
                .motsCles(request.getMotsCles())
                .statut(StatutPublication.EN_ATTENTE)
                .compte(compte)
                .build();

        // Traitement du fichier PDF si fourni
        if (fichierPdf != null && !fichierPdf.isEmpty()) {
            String chemin = sauvegarderFichierPdf(fichierPdf);
            publication.setCheminFichierPdf(chemin);
            publication.setNomFichierPdf(
                    StringUtils.cleanPath(fichierPdf.getOriginalFilename()));
        }

        Publication sauvegardee = publicationRepository.save(publication);
        log.info("Publication créée [id={}] par le compte [id={}]",
                sauvegardee.getId(), compte.getId());
        PublicationResponse cree = versResponse(sauvegardee);
        journal(ActionAudit.CREATION, sauvegardee, null, cree, null);
        return cree;
    }

    // ─── Lecture ──────────────────────────────────────────────────────────────

    public List<PublicationResponse> listerToutes() {
        return publicationRepository.findAll()
                .stream().map(this::versResponse).collect(Collectors.toList());
    }

    public List<PublicationResponse> listerPubliees() {
        return publicationRepository
                .findByStatutOrderByDateCreationDesc(StatutPublication.PUBLIEE)
                .stream().map(this::versResponse).collect(Collectors.toList());
    }

    public List<PublicationResponse> listerParStatut(StatutPublication statut) {
        return publicationRepository.findByStatut(statut)
                .stream().map(this::versResponse).collect(Collectors.toList());
    }

    public List<PublicationResponse> listerParCompte(Long compteId) {
        return publicationRepository.findByCompteId(compteId)
                .stream().map(this::versResponse).collect(Collectors.toList());
    }

    public PublicationResponse trouverParId(Long id) {
        return versResponse(trouverEntiteParId(id));
    }

    public List<PublicationResponse> rechercherParMotCle(String motCle) {
        return publicationRepository.rechercherParMotCle(motCle)
                .stream().map(this::versResponse).collect(Collectors.toList());
    }

    public List<PublicationResponse> rechercherParAnnee(int annee) {
        return publicationRepository.findByAnneePublication(annee)
                .stream().map(this::versResponse).collect(Collectors.toList());
    }

    // ─── Modification ─────────────────────────────────────────────────────────

    @Transactional
    public PublicationResponse modifier(Long id,
                                        PublicationRequest request,
                                        MultipartFile fichierPdf,
                                        Compte compte) {
        Publication publication = trouverEntiteParId(id);
        verifierPropriete(publication, compte);
        PublicationResponse avant = versResponse(publication);

        // Vérification DOI unique si changé
        if (StringUtils.hasText(request.getDoi()) &&
                !request.getDoi().equals(publication.getDoi()) &&
                publicationRepository.existsByDoi(request.getDoi())) {
            throw new IllegalArgumentException(
                    "Une publication avec ce DOI existe déjà : " + request.getDoi());
        }

        publication.setTitre(request.getTitre());
        publication.setResume(request.getResume());
        publication.setDoi(request.getDoi());
        publication.setAnneePublication(request.getAnneePublication());
        publication.setMotsCles(request.getMotsCles());
        // Retour en attente après modification
        publication.setStatut(StatutPublication.EN_ATTENTE);

        if (fichierPdf != null && !fichierPdf.isEmpty()) {
            supprimerAncienFichier(publication.getCheminFichierPdf());
            String chemin = sauvegarderFichierPdf(fichierPdf);
            publication.setCheminFichierPdf(chemin);
            publication.setNomFichierPdf(
                    StringUtils.cleanPath(fichierPdf.getOriginalFilename()));
        }

        log.info("Publication modifiée [id={}] par le compte [id={}]", id, compte.getId());
        Publication enregistree = publicationRepository.save(publication);
        PublicationResponse apres = versResponse(enregistree);
        journal(ActionAudit.MODIFICATION, enregistree, avant, apres, null);
        return apres;
    }

    // ─── Suppression ──────────────────────────────────────────────────────────

    @Transactional
    public void supprimer(Long id, Compte compte) {
        Publication publication = trouverEntiteParId(id);
        verifierPropriete(publication, compte);
        PublicationResponse avant = versResponse(publication);
        supprimerAncienFichier(publication.getCheminFichierPdf());
        publicationRepository.delete(publication);
        journal(ActionAudit.SUPPRESSION, publication, avant, null, null);
        log.info("Publication supprimée [id={}] par le compte [id={}]", id, compte.getId());
    }

    @Transactional
    public void supprimerParAdmin(Long id) {
        Publication publication = trouverEntiteParId(id);
        PublicationResponse avant = versResponse(publication);
        supprimerAncienFichier(publication.getCheminFichierPdf());
        publicationRepository.delete(publication);
        journal(ActionAudit.SUPPRESSION, publication, avant, null, null);
        log.info("Publication supprimée [id={}] par un administrateur", id);
    }

    // ─── Changement de statut (Admin) ─────────────────────────────────────────

    @Transactional
    public PublicationResponse changerStatut(Long id, ChangerStatutRequest request) {
        // Un rejet doit être motivé : le motif est transmis à l'auteur et conservé au journal d'audit.
        if (request.getStatut() == StatutPublication.REJETEE
                && (request.getMotif() == null || request.getMotif().isBlank())) {
            throw new IllegalArgumentException("Le motif du rejet est obligatoire.");
        }
        Publication publication = trouverEntiteParId(id);
        StatutPublication ancien = publication.getStatut();
        publication.setStatut(request.getStatut());
        log.info("Statut de la publication [id={}] changé en {}", id, request.getStatut());
        Publication enregistree = publicationRepository.save(publication);
        ActionAudit action = switch (request.getStatut()) {
            case PUBLIEE -> ActionAudit.VALIDATION;
            case REJETEE -> ActionAudit.REJET;
            default -> ActionAudit.MODIFICATION;
        };
        journal(action, enregistree, DonneesAudit.etat("statut", ancien == null ? null : ancien.name()),
                DonneesAudit.etat("statut", request.getStatut().name()), request.getMotif());
        return versResponse(enregistree);
    }

    private void journal(ActionAudit action, Publication p, Object avant, Object apres, String motif) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.PUBLICATION, p.getId(), p.getTitre())
                .avant(avant).apres(apres).motif(motif));
    }

    // ─── Téléchargement du fichier PDF ────────────────────────────────────────

    /**
     * Retourne le chemin absolu du fichier PDF pour le streaming dans le contrôleur.
     */
    public Path obtenirCheminFichierPdf(Long id) {
        Publication publication = trouverEntiteParId(id);
        if (!StringUtils.hasText(publication.getCheminFichierPdf())) {
            throw new FichierException(
                    "Aucun fichier PDF associé à la publication [id=" + id + "]");
        }
        Path chemin = Paths.get(publication.getCheminFichierPdf());
        if (!Files.exists(chemin)) {
            throw new FichierException("Le fichier PDF est introuvable sur le serveur.");
        }
        return chemin;
    }

    public String obtenirNomFichierPdf(Long id) {
        Publication publication = trouverEntiteParId(id);
        return StringUtils.hasText(publication.getNomFichierPdf())
                ? publication.getNomFichierPdf()
                : "publication_" + id + ".pdf";
    }

    // ─── Utilitaires privés ───────────────────────────────────────────────────

    private Publication trouverEntiteParId(Long id) {
        return publicationRepository.findById(id)
                .orElseThrow(() -> new PublicationIntrouvableException(id));
    }

    /**
     * Vérifie que le compte est bien le propriétaire de la publication.
     * Les admins contournent cette vérification via leurs propres endpoints.
     */
    private void verifierPropriete(Publication publication, Compte compte) {
        if (ProprieteContenuService.estStaff(compte)) return;
        if (!publication.getCompte().getId().equals(compte.getId())) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Vous n'êtes pas autorisé à modifier cette publication.");
        }
    }

    private String sauvegarderFichierPdf(MultipartFile fichier) {
        validerFichierPdf(fichier);
        try {
            Path repertoire = Paths.get(repertoireUpload).toAbsolutePath().normalize();
            Files.createDirectories(repertoire);

            // Nom unique pour éviter les collisions
            String nomFichier = UUID.randomUUID() + "_" +
                    StringUtils.cleanPath(fichier.getOriginalFilename());
            Path destination = repertoire.resolve(nomFichier);

            Files.copy(fichier.getInputStream(), destination,
                    StandardCopyOption.REPLACE_EXISTING);

            log.info("Fichier PDF sauvegardé : {}", destination);
            return destination.toString();
        } catch (IOException e) {
            throw new FichierException(
                    "Échec de la sauvegarde du fichier PDF : " + e.getMessage());
        }
    }

    private void validerFichierPdf(MultipartFile fichier) {
        if (fichier.isEmpty()) {
            throw new FichierException("Le fichier PDF est vide.");
        }
        String contentType = fichier.getContentType();
        if (contentType == null || !contentType.equals("application/pdf")) {
            throw new FichierException(
                    "Seuls les fichiers PDF sont acceptés. Type reçu : " + contentType);
        }
        // Limite à 20 Mo
        if (fichier.getSize() > 20 * 1024 * 1024) {
            throw new FichierException(
                    "Le fichier PDF dépasse la taille maximale autorisée (20 Mo).");
        }
    }

    private void supprimerAncienFichier(String chemin) {
        if (!StringUtils.hasText(chemin)) return;
        try {
            Path path = Paths.get(chemin);
            Files.deleteIfExists(path);
        } catch (IOException e) {
            log.warn("Impossible de supprimer l'ancien fichier PDF : {}", e.getMessage());
        }
    }

    private PublicationResponse versResponse(Publication p) {
        return PublicationResponse.builder()
                .id(p.getId())
                .titre(p.getTitre())
                .resume(p.getResume())
                .doi(p.getDoi())
                .nomFichierPdf(p.getNomFichierPdf())
                .aUnFichierPdf(StringUtils.hasText(p.getCheminFichierPdf()))
                .anneePublication(p.getAnneePublication())
                .statut(p.getStatut())
                .motsCles(p.getMotsCles())
                .compteId(p.getCompte().getId())
                .auteurNomComplet(p.getCompte().getPrenom() + " " + p.getCompte().getNom())
                .dateCreation(p.getDateCreation())
                .dateDerniereModification(p.getDateDerniereModification())
                .build();
    }
}