
package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.hibernate.Hibernate;

import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.DocumentModel.DocumentFichier;
import org.projetweb.projetweb.model.DocumentModel.DocumentHistorique;
import org.projetweb.projetweb.model.Publication;

import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentFichierRepository;
import org.projetweb.projetweb.repository.PublicationRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class DocumentService {

    private final DocumentRepository documentRepository;
    private final DocumentFichierRepository fichierRepository;
    private final PublicationRepository publicationRepository;

    @Value("${application.upload.documents-path:./uploads/documents}")
    private String repertoireUpload;

    private static final long TAILLE_MAX = 100L * 1024 * 1024;

    // =====================================================
    // 1. TELEVERSEMENT D'UN DOCUMENT
    // =====================================================

    /** Téléversement sans déposant (données de démonstration) : document visible de l'administration seule. */
    @Transactional
    public Document televerser(MultipartFile fichier) {
        return televerser(fichier, null);
    }

    @Transactional
    public Document televerser(MultipartFile fichier, Long deposantId) {

        if (fichier == null || fichier.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Le fichier est vide.");
        }

        if (fichier.getSize() > TAILLE_MAX) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La taille maximale autorisée est de 100 Mo.");
        }

        String nomOriginal = StringUtils.cleanPath(
                fichier.getOriginalFilename() == null
                        ? "document.pdf"
                        : fichier.getOriginalFilename());

        Path fichierTemporaire = null;
        Path fichierFinal = null;

        try {

            Path dossier = Paths.get(repertoireUpload)
                    .toAbsolutePath()
                    .normalize();

            Files.createDirectories(dossier);

            fichierTemporaire = Files.createTempFile(
                    dossier,
                    "document-",
                    ".tmp");

            try (InputStream input = fichier.getInputStream()) {
                Files.copy(
                        input,
                        fichierTemporaire,
                        StandardCopyOption.REPLACE_EXISTING);
            }

            // Vérification de la signature PDF
            byte[] signature = new byte[5];

            try (InputStream input = Files.newInputStream(fichierTemporaire)) {

                if (input.read(signature) != 5
                        || !new String(signature, StandardCharsets.US_ASCII)
                                .equals("%PDF-")) {

                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Le fichier envoyé n'est pas un véritable PDF.");
                }
            }

            // Vérification de la structure du PDF
            try (PDDocument pdf = Loader.loadPDF(fichierTemporaire.toFile())) {

                if (pdf.isEncrypted()) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Les PDF protégés par mot de passe ne sont pas acceptés.");
                }
            }

            String sha256 = calculerSha256(fichierTemporaire);

            // Vérification des doublons
            if (fichierRepository.existsBySha256(sha256)) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Ce document existe déjà dans la plateforme.");
            }

            String nomStockage = UUID.randomUUID() + ".pdf";

            fichierFinal = dossier.resolve(nomStockage);

            Files.move(
                    fichierTemporaire,
                    fichierFinal,
                    StandardCopyOption.REPLACE_EXISTING);

            fichierTemporaire = null;

            // Création du document
            Document document = new Document();
            document.setDeposantId(deposantId);

            String titre = Paths.get(nomOriginal)
                    .getFileName()
                    .toString();

            if (titre.toLowerCase().endsWith(".pdf")) {
                titre = titre.substring(0, titre.length() - 4);
            }

            document.setTitre(titre);
            document.setStatut(Document.StatutDocument.TELEVERSE);
            document.setVisibilite(Document.VisibiliteDocument.PRIVE);

            // Création des informations du fichier
            DocumentFichier documentFichier = new DocumentFichier();

            documentFichier.setNomOriginal(nomOriginal);
            documentFichier.setCheminFichier(fichierFinal.toString());
            documentFichier.setTypeMimeReel("application/pdf");
            documentFichier.setTaille(Files.size(fichierFinal));
            documentFichier.setSha256(sha256);
            documentFichier.setDocument(document);

            document.getFichiers().add(documentFichier);

            ajouterHistorique(
                    document,
                    "TELEVERSE",
                    "Document téléversé et vérifié. SHA-256 : " + sha256);

            Document documentEnregistre = documentRepository.saveAndFlush(document);

            Hibernate.initialize(documentEnregistre.getFichiers());
            Hibernate.initialize(documentEnregistre.getHistorique());

            log.info(
                    "Document {} téléversé avec succès.",
                    documentEnregistre.getId());

            return documentEnregistre;

        } catch (ResponseStatusException e) {

            supprimerFichierPhysique(fichierTemporaire);
            supprimerFichierPhysique(fichierFinal);

            throw e;

        } catch (DataIntegrityViolationException e) {

            supprimerFichierPhysique(fichierTemporaire);
            supprimerFichierPhysique(fichierFinal);

            log.warn("Violation de contrainte pendant le téléversement.", e);

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ce document existe déjà ou viole une contrainte en base de données.");

        } catch (IOException e) {

            supprimerFichierPhysique(fichierTemporaire);
            supprimerFichierPhysique(fichierFinal);

            log.error("Erreur pendant le téléversement.", e);

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Le fichier est invalide ou impossible à lire.");
        }
    }

    // =====================================================
    // 2. CONSULTER TOUS LES DOCUMENTS
    // =====================================================

    @Transactional(readOnly = true)
    public List<Document> trouverTousLesDocuments() {
        return documentRepository.findAll();
    }

    // =====================================================
    // 3. RECHERCHER UN DOCUMENT PAR ID
    // =====================================================

    @Transactional(readOnly = true)
    public Document trouverDocument(Long id) {

        return documentRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Document introuvable."));
    }

    // =====================================================
    // 4. VERIFIER SI UN DOCUMENT PEUT ETRE TRAITE
    // =====================================================

    @Transactional(readOnly = true)
    public boolean peutEtreTraite(Long id) {

        Document document = trouverDocument(id);

        return document.getStatut() == Document.StatutDocument.TELEVERSE;
    }

    // =====================================================
    // 5. PASSAGE AU STATUT EN TRAITEMENT
    // =====================================================

    @Transactional
    public void marquerEnTraitement(Long id) {

        Document document = trouverDocument(id);

        if (document.getStatut() != Document.StatutDocument.TELEVERSE) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Le document ne peut pas passer en traitement depuis son statut actuel.");
        }

        document.setStatut(Document.StatutDocument.EN_TRAITEMENT);

        ajouterHistorique(
                document,
                "EN_TRAITEMENT",
                "Le traitement automatique du document a commencé.");

        documentRepository.save(document);
    }

    // =====================================================
    // 6. PASSAGE AU STATUT A VERIFIER
    // =====================================================

    @Transactional
    public void marquerAVerifier(Long id) {

        Document document = trouverDocument(id);

        if (document.getStatut() != Document.StatutDocument.EN_TRAITEMENT) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Le document doit être en traitement avant de passer à la vérification.");
        }

        document.setStatut(Document.StatutDocument.A_VERIFIER);

        ajouterHistorique(
                document,
                "A_VERIFIER",
                "Le traitement initial est terminé. Le document attend une vérification.");

        documentRepository.save(document);
    }

    /** Ajoute une étape à l'historique du document (traitements annexes : indexation, IA). */
    @Transactional
    public void noter(Long id, String etape, String details) {
        Document document = trouverDocument(id);
        ajouterHistorique(document, etape, details);
        documentRepository.save(document);
    }

    // =====================================================
    // 7. GESTION DES ECHECS
    // =====================================================

    @Transactional
    public void marquerEchec(Long id, String erreur) {

        Document document = trouverDocument(id);

        if (document.getStatut() != Document.StatutDocument.TELEVERSE
                && document.getStatut() != Document.StatutDocument.EN_TRAITEMENT) {

            log.warn(
                    "Impossible de marquer le document {} en ECHEC : statut actuel = {}",
                    id,
                    document.getStatut());

            return;
        }

        document.setStatut(Document.StatutDocument.ECHEC);

        ajouterHistorique(
                document,
                "ECHEC",
                "Erreur pendant le traitement : " + erreur);

        documentRepository.save(document);

        log.error(
                "Le traitement du document {} a échoué : {}",
                id,
                erreur);
    }

    // =====================================================
    // 8. PUBLICATION MANUELLE
    // =====================================================

    @Transactional
    public void publier(Long id) {

        Document document = trouverDocument(id);

        if (document.getStatut() != Document.StatutDocument.A_VERIFIER) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Seuls les documents en attente de vérification peuvent être publiés.");
        }

        document.setStatut(Document.StatutDocument.PUBLIE);

        ajouterHistorique(
                document,
                "PUBLIE",
                "Le document a été vérifié et publié manuellement par un modérateur.");

        documentRepository.save(document);

        log.info("Document {} publié avec succès.", id);
    }

    // =====================================================
    // 9. RETRAIT D'UN DOCUMENT
    // =====================================================

    @Transactional
    public void retirer(Long id) {

        Document document = trouverDocument(id);

        if (document.getStatut() == Document.StatutDocument.RETIRE) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ce document est déjà retiré.");
        }

        document.setStatut(Document.StatutDocument.RETIRE);

        ajouterHistorique(
                document,
                "RETIRE",
                "Le document a été retiré de la plateforme.");

        documentRepository.save(document);

        log.info("Document {} retiré.", id);
    }

    // =====================================================
    // 10. RATTACHER UN DOCUMENT A UNE PUBLICATION
    // =====================================================

    @Transactional
    public void rattacherPublication(Long documentId, Long publicationId) {

        Document document = trouverDocument(documentId);

        Publication publication = publicationRepository.findById(publicationId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Publication introuvable : " + publicationId));

        document.setPublication(publication);

        ajouterHistorique(
                document,
                "PUBLICATION_RATTACHEE",
                "Document rattaché à la publication numéro " + publicationId + ".");

        documentRepository.save(document);

        log.info(
                "Document {} rattaché à la publication {}.",
                documentId,
                publicationId);
    }

    // =====================================================
    // 11. DETACHER UN DOCUMENT DE SA PUBLICATION
    // =====================================================

    @Transactional
    public void detacherPublication(Long documentId) {

        Document document = trouverDocument(documentId);

        if (document.getPublication() == null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ce document n'est associé à aucune publication.");
        }

        Long anciennePublicationId = document.getPublication().getId();

        document.setPublication(null);

        ajouterHistorique(
                document,
                "PUBLICATION_DETACHEE",
                "Document détaché de la publication numéro "
                        + anciennePublicationId + ".");

        documentRepository.save(document);

        log.info(
                "Document {} détaché de la publication {}.",
                documentId,
                anciennePublicationId);
    }

    // =====================================================
    // 12. AJOUTER UNE ENTREE DANS L'HISTORIQUE
    // =====================================================

    private void ajouterHistorique(
            Document document,
            String etape,
            String details) {

        DocumentHistorique historique = new DocumentHistorique();

        historique.setDocument(document);
        historique.setEtape(etape);
        historique.setDetails(details);

        document.getHistorique().add(historique);
    }

    // =====================================================
    // 13. CALCUL SHA-256
    // =====================================================

    private String calculerSha256(Path fichier) throws IOException {

        try {

            MessageDigest digest = MessageDigest.getInstance("SHA-256");

            try (InputStream input = Files.newInputStream(fichier)) {

                byte[] buffer = new byte[8192];
                int nombreOctets;

                while ((nombreOctets = input.read(buffer)) != -1) {
                    digest.update(buffer, 0, nombreOctets);
                }
            }

            return HexFormat.of().formatHex(digest.digest());

        } catch (NoSuchAlgorithmException e) {

            throw new IllegalStateException(
                    "Algorithme SHA-256 indisponible.",
                    e);
        }
    }

    // =====================================================
    // 14. SUPPRESSION PHYSIQUE D'UN FICHIER
    // =====================================================

    private void supprimerFichierPhysique(Path chemin) {

        if (chemin != null) {

            try {
                Files.deleteIfExists(chemin);

            } catch (IOException e) {

                log.error(
                        "Impossible de supprimer le fichier : {}",
                        chemin,
                        e);
            }
        }
    }

    @Transactional
    public void modifierVisibilite(
            Long id,
            Document.VisibiliteDocument visibilite,
            LocalDateTime dateFinEmbargo) {

        Document document = trouverDocument(id);

        if (dateFinEmbargo != null
                && !dateFinEmbargo.isAfter(LocalDateTime.now())) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La date de fin d'embargo doit être dans le futur.");
        }

        Document.VisibiliteDocument ancienneVisibilite = document.getVisibilite();

        document.setVisibilite(visibilite);
        document.setDateFinEmbargo(dateFinEmbargo);

        ajouterHistorique(
                document,
                "VISIBILITE_MODIFIEE",
                "Ancienne visibilité : " + ancienneVisibilite
                        + " | Nouvelle visibilité : " + visibilite
                        + " | Fin embargo : " + dateFinEmbargo);

        documentRepository.save(document);
    }

}
