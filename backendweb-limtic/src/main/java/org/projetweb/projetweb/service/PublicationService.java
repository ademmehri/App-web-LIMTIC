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
import org.projetweb.projetweb.model.enums.Role;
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
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class PublicationService {

    private final AuditService audit;

    private final PublicationRepository publicationRepository;

    private final PublicationDetailsService detailsService;

    private final IndexationPublications indexation;

    @Value("${application.upload.repertoire:uploads/publications}")
    private String repertoireUpload;
    // ─── Création ─────────────────────────────────────────────────────────────

    @Transactional
    public PublicationResponse creer(PublicationRequest request,
                                     PublicationDetailsDto details,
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
        detailsService.appliquer(publication, details, compte);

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

    /** Publications validées visibles par le lecteur (null : visiteur), filtrables (BUG-10). */
    public List<PublicationResponse> listerPubliees(Compte lecteur, FiltrePublications filtre) {
        return publicationRepository
                .findByStatutOrderByDateCreationDesc(StatutPublication.PUBLIEE)
                .stream().filter(p -> visible(p, lecteur)).filter(filtre == null ? x -> true : filtre::accepte)
                .sorted(PLUS_RECENTES)
                .map(this::versResponse).collect(Collectors.toList());
    }

    public List<PublicationResponse> listerPubliees() {
        return listerPubliees(null, null);
    }

    /** Publications validées dont un auteur est relié à la fiche du chercheur (ou qu'il a déposées). */
    public List<PublicationResponse> publiquesDuChercheur(Long chercheurId, Compte lecteur, FiltrePublications filtre) {
        return publiques(lecteur, filtre, p -> p.getAuteurs().stream()
                .anyMatch(a -> a.getChercheur() != null && chercheurId.equals(a.getChercheur().getId())));
    }

    /** Publications validées d'un doctorant (auteur relié à sa fiche). */
    public List<PublicationResponse> publiquesDuDoctorant(Long doctorantId, Compte lecteur, FiltrePublications filtre) {
        return publiques(lecteur, filtre, p -> p.getAuteurs().stream()
                .anyMatch(a -> a.getDoctorant() != null && doctorantId.equals(a.getDoctorant().getId())));
    }

    /** Publications validées rattachées à un axe. */
    public List<PublicationResponse> publiquesDeLAxe(Long axeId, Compte lecteur, FiltrePublications filtre) {
        return publiques(lecteur, filtre, p -> p.getAxes().stream().anyMatch(a -> axeId.equals(a.getId())));
    }

    private List<PublicationResponse> publiques(Compte lecteur, FiltrePublications filtre, Predicate<Publication> rattachee) {
        return publicationRepository.findByStatutOrderByDateCreationDesc(StatutPublication.PUBLIEE).stream()
                .filter(rattachee).filter(p -> visible(p, lecteur))
                .filter(filtre == null ? x -> true : filtre::accepte)
                .sorted(PLUS_RECENTES).map(this::versResponse).toList();
    }

    private static final Comparator<Publication> PLUS_RECENTES = Comparator
            .comparingInt(Publication::getAnneePublication).reversed()
            .thenComparing(Publication::getDateCreation, Comparator.nullsLast(Comparator.reverseOrder()));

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

    /** Fiche visible par le lecteur ; sinon introuvable (une publication non validée n'existe pas pour le public). */
    public PublicationResponse trouverVisible(Long id, Compte lecteur) {
        Publication p = trouverEntiteParId(id);
        if (!visible(p, lecteur)) throw new PublicationIntrouvableException(id);
        return versResponse(p);
    }

    public List<PublicationResponse> rechercherParMotCle(String motCle, Compte lecteur) {
        return publicationRepository.rechercherParMotCle(motCle)
                .stream().filter(p -> p.getStatut() == StatutPublication.PUBLIEE && visible(p, lecteur))
                .map(this::versResponse).collect(Collectors.toList());
    }

    public List<PublicationResponse> rechercherParAnnee(int annee, Compte lecteur) {
        return publicationRepository.findByAnneePublication(annee)
                .stream().filter(p -> p.getStatut() == StatutPublication.PUBLIEE && visible(p, lecteur))
                .map(this::versResponse).collect(Collectors.toList());
    }

    // ─── Visibilité ───────────────────────────────────────────────────────────

    /** Membre du laboratoire connecté (chercheur, administrateur, directeur) ; un visiteur inscrit n'en est pas un. */
    static boolean membre(Compte c) {
        return c != null && c.getRole() != null && c.getRole() != Role.ROLE_UTILISATEUR;
    }

    /** Déposant ou auteur relié à la fiche du compte. */
    static boolean auteur(Publication p, Compte c) {
        if (c == null) return false;
        if (p.getCompte() != null && Objects.equals(p.getCompte().getId(), c.getId())) return true;
        return p.getAuteurs().stream().anyMatch(a -> a.getChercheur() != null && a.getChercheur().getCompte() != null
                && Objects.equals(a.getChercheur().getCompte().getId(), c.getId()));
    }

    /** Fiche : validée et selon la visibilité ; toujours pour ses auteurs et l'administration. */
    public static boolean visible(Publication p, Compte lecteur) {
        if (ProprieteContenuService.estStaff(lecteur) || auteur(p, lecteur)) return true;
        if (p.getStatut() != StatutPublication.PUBLIEE) return false;
        return switch (p.visibiliteEffective()) {
            case PUBLIC, RESUME -> true;
            case INTERNE -> membre(lecteur);
            case PRIVE -> false;
        };
    }

    /** PDF : public seulement en visibilité PUBLIC ; membres connectés pour RÉSUMÉ et INTERNE. */
    public static boolean pdfAccessible(Publication p, Compte lecteur) {
        if (ProprieteContenuService.estStaff(lecteur) || auteur(p, lecteur)) return true;
        if (p.getStatut() != StatutPublication.PUBLIEE) return false;
        return switch (p.visibiliteEffective()) {
            case PUBLIC -> true;
            case RESUME, INTERNE -> membre(lecteur);
            case PRIVE -> false;
        };
    }

    // ─── Modification ─────────────────────────────────────────────────────────

    @Transactional
    public PublicationResponse modifier(Long id,
                                        PublicationRequest request,
                                        PublicationDetailsDto details,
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
        detailsService.appliquer(publication, details, publication.getCompte());
        // Retour en attente après modification (resoumission après un rejet : le motif est effacé)
        boolean etaitPubliee = publication.getStatut() == StatutPublication.PUBLIEE;
        publication.setStatut(StatutPublication.EN_ATTENTE);
        publication.setMotifRejet(null);
        if (etaitPubliee) indexation.retirer(publication.getId());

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
        indexation.retirer(id);
        journal(ActionAudit.SUPPRESSION, publication, avant, null, null);
        log.info("Publication supprimée [id={}] par le compte [id={}]", id, compte.getId());
    }

    @Transactional
    public void supprimerParAdmin(Long id) {
        Publication publication = trouverEntiteParId(id);
        PublicationResponse avant = versResponse(publication);
        supprimerAncienFichier(publication.getCheminFichierPdf());
        publicationRepository.delete(publication);
        indexation.retirer(id);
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
        publication.setMotifRejet(request.getStatut() == StatutPublication.REJETEE ? request.getMotif().trim() : null);
        log.info("Statut de la publication [id={}] changé en {}", id, request.getStatut());
        Publication enregistree = publicationRepository.save(publication);
        // Index pgvector : seules les publications validées servent aux recommandations et à la recherche par le sens
        if (request.getStatut() == StatutPublication.PUBLIEE) indexation.indexer(enregistree);
        else if (ancien == StatutPublication.PUBLIEE) indexation.retirer(enregistree.getId());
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
    public Path obtenirCheminFichierPdf(Long id, Compte lecteur) {
        Publication publication = trouverEntiteParId(id);
        if (!visible(publication, lecteur)) throw new PublicationIntrouvableException(id);
        if (!pdfAccessible(publication, lecteur)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Le PDF de cette publication est réservé aux membres du laboratoire.");
        }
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

    PublicationResponse versResponse(Publication p) {
        PublicationResponse r = PublicationResponse.builder()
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
                .comptePrenom(p.getCompte().getPrenom())
                .compteNom(p.getCompte().getNom())
                .dateCreation(p.getDateCreation())
                .dateDerniereModification(p.getDateDerniereModification())
                .build();
        detailsService.completer(r, p);
        return r;
    }

    /** Filtres des listes publiques : type (ou famille CONFERENCE), année, intervalle, axe, indexation, texte. */
    public record FiltrePublications(String type, Integer annee, Integer depuis, Integer jusqua, Long axe,
                                     String indexation, String q) {

        public boolean accepte(Publication p) {
            if (type != null && !type.isBlank()) {
                String t = type.trim().toUpperCase(Locale.ROOT);
                if (p.getType() == null) return false;
                if (t.equals("CONFERENCE") ? !p.getType().conference() : !p.getType().name().equals(t)) return false;
            }
            if (annee != null && p.getAnneePublication() != annee) return false;
            if (depuis != null && p.getAnneePublication() < depuis) return false;
            if (jusqua != null && p.getAnneePublication() > jusqua) return false;
            if (axe != null && p.getAxes().stream().noneMatch(a -> axe.equals(a.getId()))) return false;
            if (indexation != null && !indexation.isBlank() && p.getIndexations().stream()
                    .noneMatch(i -> i.equalsIgnoreCase(indexation.trim()))) return false;
            if (q != null && !q.isBlank()) {
                String n = q.trim().toLowerCase(Locale.ROOT);
                String texte = String.join(" ", p.getTitre(), nz(p.getResume()), String.join(" ", p.getMotsCles()),
                        nz(PublicationDetailsService.auteursTexte(p)), nz(PublicationDetailsService.venue(p))).toLowerCase(Locale.ROOT);
                if (!texte.contains(n)) return false;
            }
            return true;
        }

        private static String nz(String s) {
            return s == null ? "" : s;
        }
    }
}