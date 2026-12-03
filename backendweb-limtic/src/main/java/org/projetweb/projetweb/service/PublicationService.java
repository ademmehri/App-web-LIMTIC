package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.PublicationDtos.*;
import org.projetweb.projetweb.exception.FichierException;
import org.projetweb.projetweb.exception.PublicationIntrouvableException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.Publication.StatutPublication;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.enums.TypePublication;
import org.projetweb.projetweb.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Gestion des publications (H-01 à H-06). Propriétaire : Ahmed.
 *
 * <p>Règles d'accès : un visiteur ne voit que les publications PUBLIEE. Le créateur, un chercheur
 * auteur de la publication et l'administrateur voient aussi les autres. Le créateur, un auteur
 * interne et l'administrateur peuvent modifier ; seuls le créateur et l'administrateur suppriment.
 * Une publication VERROUILLEE (clôture de campagne) n'est modifiable par personne.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class PublicationService {

    private static final int TAILLE_MAX_PAGE = 100;
    private static final Map<String, String> CLES_TRI = Map.of(
            "annee", "anneePublication",
            "titre", "titre",
            "type", "typePublication",
            "auteur", "premierAuteur",
            "date", "dateCreation",
            "quartile", "quartile",
            "statut", "statut");

    private final PublicationRepository publicationRepository;
    private final JournalRepository journalRepository;
    private final ConferenceRepository conferenceRepository;
    private final DomaineRepository domaineRepository;
    private final ChercheurRepository chercheurRepository;
    private final DoctorantRepository doctorantRepository;
    private final CadreEquivalentRepository cadreEquivalentRepository;
    private final ReglesIndexationService reglesIndexationService;
    private final PublicationMapper mapper;
    private final IaService iaService;

    @Value("${application.upload.path:./uploads/publications}")
    private String repertoireUpload;

    /** Exige un motif pour passer une publication à REJETEE (H-05). Mettre false pour désactiver. */
    @Value("${application.publications.motif-rejet-obligatoire:true}")
    private boolean motifRejetObligatoire;

    // ═════════════════════════════════════════════════════════════════════════
    //  Création
    // ═════════════════════════════════════════════════════════════════════════

    /**
     * @param json true pour les nouveaux endpoints JSON (remplacement complet, contrôle strict
     *             à la soumission) ; false pour le multipart historique (comportement inchangé :
     *             la publication est soumise directement, sans contrôle des champs du rapport).
     */
    @Transactional
    public PublicationResponse creer(PublicationRequest request, MultipartFile fichierPdf,
                                     Compte acteur, boolean json) {
        String doi = normaliserDoi(request.getDoi());
        verifierDoiUnique(doi, null);

        Publication p = Publication.builder()
                .titre(request.getTitre().trim())
                .anneePublication(request.getAnneePublication())
                .compte(acteur)
                .build();
        p.setDoi(doi);
        p.setTitreNormalise(TitreNormaliseur.normaliser(p.getTitre()));
        p.setAnneeReference(request.getAnneeReference() != null
                ? request.getAnneeReference() : request.getAnneePublication());

        appliquerRequete(p, request, json);

        // Pas d'auteurs fournis : le soumetteur devient premier auteur s'il a une fiche chercheur
        if (request.getAuteurs() == null) {
            chercheurRepository.findByCompteId(acteur.getId()).ifPresent(ch -> {
                AuteurPublication a = new AuteurPublication();
                a.setPublication(p);
                a.setOrdre(1);
                a.setChercheur(ch);
                p.getAuteurs().add(a);
                p.setPremierAuteur(PublicationMapper.nomPourTri(a));
            });
        }

        boolean brouillon = json && Boolean.TRUE.equals(request.getBrouillon());
        if (brouillon) {
            p.setStatutValidation(StatutValidation.BROUILLON);
        } else {
            if (json) {
                exigerChampsComplets(p);
            }
            p.setStatutValidation(StatutValidation.SOUMIS);
        }

        if (fichierPdf != null && !fichierPdf.isEmpty()) {
            attacherPdf(p, fichierPdf);
        }

        Publication sauvegardee = publicationRepository.save(p);
        log.info("Publication créée [id={}] par le compte [id={}]", sauvegardee.getId(), acteur.getId());
        return avecAvertissements(versResponse(sauvegardee), sauvegardee);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Lecture
    // ═════════════════════════════════════════════════════════════════════════

    /** Historique : toutes les publications publiées, les plus récentes d'abord (tableau). */
    public List<PublicationResponse> listerPubliees() {
        return listerSpec(PublicationFiltre.builder().publieesSeulement(true).build(),
                Sort.by(Sort.Direction.DESC, "dateCreation"));
    }

    public List<PublicationResponse> rechercherParMotCle(String motCle) {
        return listerSpec(PublicationFiltre.builder().publieesSeulement(true).q(motCle).build(),
                Sort.by(Sort.Direction.DESC, "dateCreation"));
    }

    public List<PublicationResponse> rechercherParAnnee(int annee) {
        return listerSpec(PublicationFiltre.builder().publieesSeulement(true).annee(annee).build(),
                Sort.by(Sort.Direction.DESC, "dateCreation"));
    }

    /** Publications créées par le compte OU dont le compte est un chercheur auteur. */
    public List<PublicationResponse> listerMesPublications(Compte acteur) {
        PublicationFiltre f = PublicationFiltre.builder().deCompteId(acteur.getId()).build();
        chercheurRepository.findByCompteId(acteur.getId())
                .ifPresent(ch -> f.setDeChercheurId(ch.getId()));
        return listerSpec(f, Sort.by(Sort.Direction.DESC, "dateCreation"));
    }

    public List<PublicationResponse> listerToutes() {
        return listerSpec(new PublicationFiltre(), Sort.by(Sort.Direction.DESC, "dateCreation"));
    }

    public List<PublicationResponse> listerParStatut(StatutPublication statut) {
        return listerSpec(PublicationFiltre.builder().statut(statut).build(),
                Sort.by(Sort.Direction.DESC, "dateCreation"));
    }

    /**
     * Recherche paginée (H-06).
     *
     * @param admin true : tous statuts (filtres statut/statutValidation honorés) ;
     *              false : publiées uniquement, quel que soit le filtre reçu.
     */
    public PageResponse<PublicationResponse> rechercher(PublicationFiltre filtre, int page, int size,
                                                        String tri, boolean admin) {
        filtre.restreindre(admin);

        int taille = Math.min(Math.max(size, 1), TAILLE_MAX_PAGE);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), taille, construireTri(tri));

        Specification<Publication> spec =
                PublicationSpecifications.depuisFiltre(filtre, reglesIndexationService.impactees());
        Page<Publication> resultat = publicationRepository.findAll(spec, pageable);

        Map<Indexation, Boolean> regles = reglesIndexationService.regles();
        List<PublicationResponse> contenu = resultat.getContent().stream()
                .map(p -> mapper.versResponse(p, regles))
                .collect(Collectors.toList());
        return new PageResponse<>(contenu, resultat.getNumber(), resultat.getSize(),
                resultat.getTotalElements(), resultat.getTotalPages());
    }

    /** Détail : une publication non publiée n'est visible que de son créateur, de ses auteurs et de l'admin. */
    public PublicationResponse trouverParId(Long id, Compte acteur) {
        Publication p = trouverEntite(id);
        if (!estPubliee(p) && !peutVoir(p, acteur)) {
            throw new PublicationIntrouvableException(id);
        }
        return versResponse(p);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Modification / suppression
    // ═════════════════════════════════════════════════════════════════════════

    @Transactional
    public PublicationResponse modifier(Long id, PublicationRequest request, MultipartFile fichierPdf,
                                        Compte acteur, boolean json) {
        Publication p = trouverEntite(id);
        verifierEdition(p, acteur);

        String doi = normaliserDoi(request.getDoi());
        verifierDoiUnique(doi, id);

        p.setTitre(request.getTitre().trim());
        p.setTitreNormalise(TitreNormaliseur.normaliser(p.getTitre()));
        p.setAnneePublication(request.getAnneePublication());
        p.setDoi(doi);
        if (request.getAnneeReference() != null) {
            p.setAnneeReference(request.getAnneeReference());
        }
        appliquerRequete(p, request, json);

        if (!estAdmin(acteur)) {
            // Le propriétaire/auteur repasse la publication en validation (comportement historique)
            boolean brouillon = json && Boolean.TRUE.equals(request.getBrouillon());
            if (!brouillon && json) {
                exigerChampsComplets(p);
            }
            p.setStatutValidation(brouillon ? StatutValidation.BROUILLON : StatutValidation.SOUMIS);
            p.setMotifRejet(null);
            p.setValidePar(null);
            p.setValideLe(null);
        }
        // Un administrateur conserve le statut courant (il peut corriger une publication validée).

        if (fichierPdf != null && !fichierPdf.isEmpty()) {
            supprimerFichier(p.getCheminFichierPdf());
            attacherPdf(p, fichierPdf);
        }

        Publication sauvegardee = publicationRepository.save(p);
        indexerSiPubliee(sauvegardee);
        log.info("Publication modifiée [id={}] par le compte [id={}]", id, acteur.getId());
        return avecAvertissements(versResponse(sauvegardee), sauvegardee);
    }

    @Transactional
    public void supprimer(Long id, Compte acteur) {
        Publication p = trouverEntite(id);
        if (p.getStatutValidation() == StatutValidation.VERROUILLE) {
            throw new IllegalArgumentException(
                    "Publication verrouillée : la campagne doit être rouverte pour la supprimer.");
        }
        if (!estAdmin(acteur) && !estCreateur(p, acteur)) {
            throw new AccessDeniedException("Vous n'êtes pas autorisé à supprimer cette publication.");
        }
        supprimerFichier(p.getCheminFichierPdf());
        publicationRepository.delete(p);
        desindexer(id);
        log.info("Publication supprimée [id={}] par le compte [id={}]", id, acteur.getId());
    }

    @Transactional
    public void supprimerParAdmin(Long id) {
        Publication p = trouverEntite(id);
        if (p.getStatutValidation() == StatutValidation.VERROUILLE) {
            throw new IllegalArgumentException(
                    "Publication verrouillée : la campagne doit être rouverte pour la supprimer.");
        }
        supprimerFichier(p.getCheminFichierPdf());
        publicationRepository.delete(p);
        desindexer(id);
        log.info("Publication supprimée [id={}] par un administrateur", id);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Workflow de validation (H-05) — mêmes règles que WorkflowService (Iheb)
    // ═════════════════════════════════════════════════════════════════════════

    /** BROUILLON -> SOUMIS (créateur, auteur interne ou admin), avec contrôle des champs obligatoires. */
    @Transactional
    public PublicationResponse soumettre(Long id, Compte acteur) {
        Publication p = trouverEntite(id);
        verifierEdition(p, acteur);
        if (p.getStatutValidation() != StatutValidation.BROUILLON) {
            throw new IllegalArgumentException(
                    "Seul un brouillon peut être soumis (statut actuel : " + p.getStatutValidation() + ").");
        }
        exigerChampsComplets(p);
        appliquerValidation(p, StatutValidation.SOUMIS, null, acteur);
        return enregistrer(p);
    }

    /** SOUMIS -> VALIDE (admin). */
    @Transactional
    public PublicationResponse valider(Long id, Compte acteur) {
        Publication p = trouverEntite(id);
        if (p.getStatutValidation() != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seule une publication soumise peut être validée (statut actuel : "
                            + p.getStatutValidation() + ").");
        }
        appliquerValidation(p, StatutValidation.VALIDE, null, acteur);
        return enregistrer(p);
    }

    /** SOUMIS -> BROUILLON avec motif obligatoire (admin). */
    @Transactional
    public PublicationResponse rejeter(Long id, String motif, Compte acteur) {
        Publication p = trouverEntite(id);
        if (!StringUtils.hasText(motif)) {
            throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
        }
        if (p.getStatutValidation() != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seule une publication soumise peut être rejetée (statut actuel : "
                            + p.getStatutValidation() + ").");
        }
        appliquerValidation(p, StatutValidation.BROUILLON, motif.trim(), acteur);
        return enregistrer(p);
    }

    /**
     * Historique : PATCH /api/admin/publications/{id}/statut. L'administrateur peut forcer un statut
     * (sauf sur une publication verrouillée). PUBLIEE -> VALIDE, EN_ATTENTE -> SOUMIS,
     * REJETEE -> BROUILLON + motif, BROUILLON -> BROUILLON.
     */
    @Transactional
    public PublicationResponse changerStatut(Long id, ChangerStatutRequest request, Compte acteur) {
        Publication p = trouverEntite(id);
        if (p.getStatutValidation() == StatutValidation.VERROUILLE) {
            throw new IllegalArgumentException(
                    "Publication verrouillée : la campagne doit être rouverte pour changer son statut.");
        }
        switch (request.getStatut()) {
            case PUBLIEE -> appliquerValidation(p, StatutValidation.VALIDE, null, acteur);
            case EN_ATTENTE -> appliquerValidation(p, StatutValidation.SOUMIS, null, acteur);
            case BROUILLON -> appliquerValidation(p, StatutValidation.BROUILLON, null, acteur);
            case REJETEE -> {
                if (motifRejetObligatoire && !StringUtils.hasText(request.getMotif())) {
                    throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
                }
                String motif = StringUtils.hasText(request.getMotif())
                        ? request.getMotif().trim() : Publication.MOTIF_REJET_HISTORIQUE;
                appliquerValidation(p, StatutValidation.BROUILLON, motif, acteur);
            }
        }
        log.info("Statut de la publication [id={}] changé en {}", id, request.getStatut());
        return enregistrer(p);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Fichier PDF
    // ═════════════════════════════════════════════════════════════════════════

    /** Remplace le PDF d'une publication sans toucher à son statut. */
    @Transactional
    public PublicationResponse televerserPdf(Long id, MultipartFile fichierPdf, Compte acteur) {
        Publication p = trouverEntite(id);
        verifierEdition(p, acteur);
        supprimerFichier(p.getCheminFichierPdf());
        attacherPdf(p, fichierPdf);
        return versResponse(publicationRepository.save(p));
    }

    /** Chemin du PDF ; même règle de visibilité que le détail. */
    public Path obtenirCheminFichierPdf(Long id, Compte acteur) {
        Publication p = trouverEntite(id);
        if (!estPubliee(p) && !peutVoir(p, acteur)) {
            throw new PublicationIntrouvableException(id);
        }
        if (!StringUtils.hasText(p.getCheminFichierPdf())) {
            throw new FichierException("Aucun fichier PDF associé à la publication [id=" + id + "]");
        }
        Path chemin = Paths.get(p.getCheminFichierPdf());
        if (!Files.exists(chemin)) {
            throw new FichierException("Le fichier PDF est introuvable sur le serveur.");
        }
        return chemin;
    }

    public String obtenirNomFichierPdf(Long id) {
        Publication p = trouverEntite(id);
        return StringUtils.hasText(p.getNomFichierPdf()) ? p.getNomFichierPdf() : "publication_" + id + ".pdf";
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Application d'une requête sur l'entité
    // ═════════════════════════════════════════════════════════════════════════

    /**
     * @param complet true (JSON) : une valeur absente efface le champ ;
     *                false (multipart historique) : une valeur absente conserve l'existant.
     */
    private void appliquerRequete(Publication p, PublicationRequest r, boolean complet) {
        p.setResume(r.getResume());

        p.getMotsCles().clear();
        if (r.getMotsCles() != null) {
            r.getMotsCles().stream()
                    .filter(StringUtils::hasText)
                    .map(String::trim)
                    .distinct()
                    .forEach(p.getMotsCles()::add);
        }

        if (r.getType() != null) {
            p.setTypePublication(r.getType());
        } else if (complet || p.getTypePublication() == null) {
            p.setTypePublication(TypePublication.ARTICLE_JOURNAL);
        }

        Journal journal = resoudreJournal(r.getJournalId(), r.getJournalNom());
        p.setJournal(choisir(complet, journal, p.getJournal()));
        Conference conference = resoudreConference(r.getConferenceId(), r.getConferenceNom());
        p.setConference(choisir(complet, conference, p.getConference()));

        p.setVolume(choisir(complet, r.getVolume(), p.getVolume()));
        p.setNumero(choisir(complet, r.getNumero(), p.getNumero()));
        p.setPages(choisir(complet, r.getPages(), p.getPages()));
        p.setImpactFactor(choisir(complet, r.getImpactFactor(), p.getImpactFactor()));
        p.setQuartile(choisir(complet, r.getQuartile(), p.getQuartile()));
        p.setSnip(choisir(complet, r.getSnip(), p.getSnip()));
        p.setLieu(choisir(complet, r.getLieu(), p.getLieu()));
        p.setPays(choisir(complet, r.getPays(), p.getPays()));
        p.setCoreRank(choisir(complet, r.getCoreRank(), p.getCoreRank()));
        p.setEditeur(choisir(complet, r.getEditeur(), p.getEditeur()));
        p.setEdition(choisir(complet, r.getEdition(), p.getEdition()));
        p.setIsbn(choisir(complet, r.getIsbn(), p.getIsbn()));
        p.setIndexation(choisir(complet, r.getIndexation(), p.getIndexation()));

        completerDepuisVenue(p);

        if (r.getAxeIds() != null) {
            appliquerAxes(p, r.getAxeIds());
        }
        if (r.getAuteurs() != null) {
            appliquerAuteurs(p, r.getAuteurs());
        }
    }

    private static <T> T choisir(boolean complet, T nouveau, T ancien) {
        return complet ? nouveau : (nouveau != null ? nouveau : ancien);
    }

    /** Reprend le classement de la venue (instantané) quand la publication n'en précise pas. */
    private void completerDepuisVenue(Publication p) {
        Journal j = p.getJournal();
        if (j != null) {
            if (p.getQuartile() == null) p.setQuartile(j.getQuartile());
            if (p.getImpactFactor() == null) p.setImpactFactor(j.getImpactFactor());
            if (p.getSnip() == null) p.setSnip(j.getSnip());
        }
        Conference c = p.getConference();
        if (c != null) {
            if (p.getCoreRank() == null) p.setCoreRank(c.getCoreRank());
            if (p.getIndexation() == null) p.setIndexation(c.getIndexation());
        }
    }

    private Journal resoudreJournal(Long id, String nom) {
        if (id != null) {
            return journalRepository.findById(id)
                    .orElseThrow(() -> new ResourceNotFoundException("Journal", id));
        }
        if (StringUtils.hasText(nom)) {
            String n = nom.trim();
            return journalRepository.findByNomIgnoreCase(n)
                    .orElseGet(() -> journalRepository.save(Journal.builder().nom(n).build()));
        }
        return null;
    }

    private Conference resoudreConference(Long id, String nom) {
        if (id != null) {
            return conferenceRepository.findById(id)
                    .orElseThrow(() -> new ResourceNotFoundException("Conférence", id));
        }
        if (StringUtils.hasText(nom)) {
            String n = nom.trim();
            return conferenceRepository.findByNomIgnoreCase(n)
                    .orElseGet(() -> conferenceRepository.save(Conference.builder().nom(n).build()));
        }
        return null;
    }

    private void appliquerAxes(Publication p, List<Long> axeIds) {
        List<Long> ids = axeIds.stream().filter(Objects::nonNull).distinct().collect(Collectors.toList());
        List<Domaine> trouves = domaineRepository.findAllById(ids);
        if (trouves.size() != ids.size()) {
            Set<Long> connus = trouves.stream().map(Domaine::getId).collect(Collectors.toSet());
            List<Long> manquants = ids.stream().filter(i -> !connus.contains(i)).collect(Collectors.toList());
            throw new ResourceNotFoundException("Axe de recherche", manquants);
        }
        p.getAxes().clear();
        p.getAxes().addAll(trouves);
    }

    /** H-03 : remplace la liste ordonnée des auteurs (l'ordre de la requête fait foi). */
    private void appliquerAuteurs(Publication p, List<AuteurRequest> demandes) {
        List<AuteurPublication> nouveaux = new ArrayList<>();
        Set<String> vus = new HashSet<>();
        int ordre = 1;

        for (AuteurRequest d : demandes) {
            boolean externe = StringUtils.hasText(d.getNomExterne());
            int options = (d.getChercheurId() != null ? 1 : 0) + (d.getDoctorantId() != null ? 1 : 0)
                    + (d.getCadreId() != null ? 1 : 0) + (externe ? 1 : 0);
            if (options != 1) {
                throw new IllegalArgumentException("Auteur n°" + ordre + " : renseignez soit un membre "
                        + "interne (chercheur, doctorant ou cadre), soit un nom externe.");
            }

            AuteurPublication a = new AuteurPublication();
            a.setPublication(p);
            a.setOrdre(ordre);
            String cle;
            if (d.getChercheurId() != null) {
                Long cid = d.getChercheurId();
                Chercheur ch = chercheurRepository.findById(cid)
                        .orElseThrow(() -> new ResourceNotFoundException("Chercheur", cid));
                a.setChercheur(ch);
                if (ch.getCompte() != null) {
                    a.setNomExterne(ch.getCompte().getNom());
                    a.setPrenomExterne(ch.getCompte().getPrenom());
                }
                cle = "C" + cid;
            } else if (d.getDoctorantId() != null) {
                Long did = d.getDoctorantId();
                Doctorant dr = doctorantRepository.findById(did)
                        .orElseThrow(() -> new ResourceNotFoundException("Doctorant", did));
                a.setDoctorant(dr);
                a.setNomExterne(dr.getNom());
                a.setPrenomExterne(dr.getPrenom());
                cle = "D" + did;
            } else if (d.getCadreId() != null) {
                Long kid = d.getCadreId();
                CadreEquivalent ca = cadreEquivalentRepository.findById(kid)
                        .orElseThrow(() -> new ResourceNotFoundException("Cadre équivalent", kid));
                a.setCadre(ca);
                a.setNomExterne(ca.getNom());
                a.setPrenomExterne(ca.getPrenom());
                cle = "K" + kid;
            } else {
                a.setNomExterne(d.getNomExterne().trim());
                a.setPrenomExterne(StringUtils.hasText(d.getPrenomExterne()) ? d.getPrenomExterne().trim() : null);
                cle = "E" + (a.getNomExterne() + "|" + (a.getPrenomExterne() == null ? "" : a.getPrenomExterne()))
                        .toLowerCase(Locale.ROOT);
            }
            if (!vus.add(cle)) {
                throw new IllegalArgumentException("Auteur n°" + ordre + " : cet auteur figure déjà dans la liste.");
            }
            nouveaux.add(a);
            ordre++;
        }

        p.getAuteurs().clear();
        p.getAuteurs().addAll(nouveaux);
        p.setPremierAuteur(nouveaux.isEmpty() ? null : PublicationMapper.nomPourTri(nouveaux.get(0)));
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Règles métier
    // ═════════════════════════════════════════════════════════════════════════

    private void exigerChampsComplets(Publication p) {
        List<String> manquants = p.champsManquantsFormulaire();
        if (!manquants.isEmpty()) {
            throw new IllegalArgumentException("Champs obligatoires manquants : "
                    + String.join(", ", manquants) + ".");
        }
    }

    private void appliquerValidation(Publication p, StatutValidation cible, String motif, Compte acteur) {
        switch (cible) {
            case SOUMIS -> {
                p.setStatutValidation(StatutValidation.SOUMIS);
                p.setMotifRejet(null);
                p.setValidePar(null);
                p.setValideLe(null);
            }
            case VALIDE -> {
                p.setStatutValidation(StatutValidation.VALIDE);
                p.setMotifRejet(null);
                p.setValidePar(acteur.getEmail());
                p.setValideLe(LocalDateTime.now());
            }
            case BROUILLON -> {
                p.setStatutValidation(StatutValidation.BROUILLON);
                p.setMotifRejet(motif);
                p.setValidePar(null);
                p.setValideLe(null);
            }
            default -> throw new IllegalArgumentException("Transition non autorisée vers " + cible + ".");
        }
    }

    private PublicationResponse enregistrer(Publication p) {
        Publication sauvegardee = publicationRepository.save(p);
        indexerSiPubliee(sauvegardee);
        return versResponse(sauvegardee);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Droits d'accès
    // ═════════════════════════════════════════════════════════════════════════

    private boolean estAdmin(Compte c) {
        return c != null && c.getRole() == Role.ROLE_ADMIN;
    }

    private boolean estCreateur(Publication p, Compte c) {
        return c != null && p.getCompte().getId().equals(c.getId());
    }

    private boolean estAuteurInterne(Publication p, Compte c) {
        if (c == null) return false;
        return chercheurRepository.findByCompteId(c.getId())
                .map(ch -> p.getAuteurs().stream().anyMatch(a ->
                        a.getChercheur() != null && a.getChercheur().getId().equals(ch.getId())))
                .orElse(false);
    }

    private boolean peutVoir(Publication p, Compte c) {
        return estAdmin(c) || estCreateur(p, c) || estAuteurInterne(p, c);
    }

    private void verifierEdition(Publication p, Compte c) {
        if (p.getStatutValidation() == StatutValidation.VERROUILLE) {
            throw new IllegalArgumentException(
                    "Publication verrouillée : la campagne doit être rouverte pour la modifier.");
        }
        if (!peutVoir(p, c)) {
            throw new AccessDeniedException("Vous n'êtes pas autorisé à modifier cette publication.");
        }
    }

    private boolean estPubliee(Publication p) {
        StatutValidation sv = p.getStatutValidation();
        return sv == StatutValidation.VALIDE || sv == StatutValidation.VERROUILLE;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Utilitaires
    // ═════════════════════════════════════════════════════════════════════════

    private Publication trouverEntite(Long id) {
        return publicationRepository.findById(id).orElseThrow(() -> new PublicationIntrouvableException(id));
    }

    private PublicationResponse versResponse(Publication p) {
        return mapper.versResponse(p, reglesIndexationService.regles());
    }

    private List<PublicationResponse> listerSpec(PublicationFiltre filtre, Sort tri) {
        Specification<Publication> spec =
                PublicationSpecifications.depuisFiltre(filtre, reglesIndexationService.impactees());
        Map<Indexation, Boolean> regles = reglesIndexationService.regles();
        return publicationRepository.findAll(spec, tri).stream()
                .map(p -> mapper.versResponse(p, regles))
                .collect(Collectors.toList());
    }

    /** Tri demandé « cle,asc|desc » (cles : annee, titre, type, auteur, date, quartile, statut). */
    private Sort construireTri(String tri) {
        if (!StringUtils.hasText(tri)) {
            return Sort.by(Sort.Direction.DESC, "anneePublication").and(Sort.by(Sort.Direction.ASC, "titre"));
        }
        String[] parts = tri.split(",");
        String propriete = CLES_TRI.get(parts[0].trim().toLowerCase(Locale.ROOT));
        if (propriete == null) {
            throw new IllegalArgumentException("Tri inconnu : " + parts[0] + " (attendu : "
                    + String.join(", ", new TreeSet<>(CLES_TRI.keySet())) + ").");
        }
        Sort.Direction sens = (parts.length > 1 && "desc".equalsIgnoreCase(parts[1].trim()))
                ? Sort.Direction.DESC : Sort.Direction.ASC;
        return Sort.by(sens, propriete).and(Sort.by(Sort.Direction.DESC, "id"));
    }

    /** DOI en minuscules, sans préfixe d'URL ; null si vide. */
    static String normaliserDoi(String doi) {
        if (!StringUtils.hasText(doi)) return null;
        String d = doi.trim().toLowerCase(Locale.ROOT);
        for (String prefixe : new String[]{"https://doi.org/", "http://doi.org/",
                "https://dx.doi.org/", "http://dx.doi.org/", "doi:"}) {
            if (d.startsWith(prefixe)) {
                d = d.substring(prefixe.length());
                break;
            }
        }
        return d.isBlank() ? null : d;
    }

    private void verifierDoiUnique(String doi, Long idCourant) {
        if (doi == null) return;
        boolean existe = (idCourant == null)
                ? publicationRepository.existsByDoiIgnoreCase(doi)
                : publicationRepository.existsByDoiIgnoreCaseAndIdNot(doi, idCourant);
        if (existe) {
            throw new IllegalArgumentException("Une publication avec ce DOI existe déjà : " + doi);
        }
    }

    /**
     * Indexe la publication dans le vector store (module IA) si elle est validée, une fois la
     * transaction validée. Idempotent (identifiant vectoriel fixe). Appelée aussi par WorkflowService.
     */
    public void indexerSiPubliee(Publication p) {
        StatutValidation sv = p.getStatutValidation();
        if (sv != StatutValidation.VALIDE && sv != StatutValidation.VERROUILLE) return;

        final Long id = p.getId();
        final String titre = p.getTitre();
        final String resume = p.getResume() == null ? "" : p.getResume();
        Runnable indexer = () -> {
            try {
                iaService.indexerPublication(id, titre, resume);
            } catch (Exception e) {
                log.warn("Indexation IA impossible pour la publication {} : {}", id, e.getMessage());
            }
        };
        apresCommit(indexer);
    }

    private void desindexer(Long id) {
        apresCommit(() -> {
            try {
                iaService.desindexerPublication(id);
            } catch (Exception e) {
                log.warn("Retrait du vector store impossible pour la publication {} : {}", id, e.getMessage());
            }
        });
    }

    private void apresCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    // ─── Doublons (H-08) ─────────────────────────────────────────────────────

    /** DOI identique = bloquant (voir verifierDoiUnique) ; titre identique = simple avertissement. */
    private PublicationResponse avecAvertissements(PublicationResponse reponse, Publication p) {
        if (p.getTitreNormalise() != null) {
            List<String> avertissements = publicationRepository.findByTitreNormalise(p.getTitreNormalise())
                    .stream()
                    .filter(d -> !d.getId().equals(p.getId()))
                    .map(d -> "Une publication au titre identique existe déjà (n°" + d.getId()
                            + ", " + d.getAnneePublication() + ").")
                    .collect(Collectors.toList());
            if (!avertissements.isEmpty()) {
                reponse.setAvertissements(avertissements);
            }
        }
        return reponse;
    }

    /**
     * Doublons probables, pour avertir pendant la saisie. Ne renvoie que des publications que
     * l'appelant a le droit de voir (publiées, ou les siennes / celles dont il est auteur / admin).
     */
    public List<DoublonDto> rechercherDoublons(String titre, String doi, Long exclureId, Compte acteur) {
        Map<Long, DoublonDto> trouves = new LinkedHashMap<>();
        String doiNormalise = normaliserDoi(doi);
        if (doiNormalise != null) {
            for (Publication d : publicationRepository.findByDoiIgnoreCase(doiNormalise)) {
                ajouterDoublon(trouves, d, "DOI identique", exclureId, acteur);
            }
        }
        String titreNormalise = TitreNormaliseur.normaliser(titre);
        if (titreNormalise != null) {
            for (Publication d : publicationRepository.findByTitreNormalise(titreNormalise)) {
                ajouterDoublon(trouves, d, "Titre identique", exclureId, acteur);
            }
        }
        return new ArrayList<>(trouves.values());
    }

    private void ajouterDoublon(Map<Long, DoublonDto> cible, Publication d, String motif,
                                Long exclureId, Compte acteur) {
        if (d.getId().equals(exclureId) || cible.containsKey(d.getId())) return;
        if (!estPubliee(d) && !peutVoir(d, acteur)) return;
        cible.put(d.getId(), new DoublonDto(d.getId(), d.getTitre(), d.getAnneePublication(), d.getDoi(), motif));
    }

    // ─── Fichiers ────────────────────────────────────────────────────────────

    private void attacherPdf(Publication p, MultipartFile fichier) {
        p.setCheminFichierPdf(sauvegarderFichierPdf(fichier));
        p.setNomFichierPdf(StringUtils.cleanPath(
                fichier.getOriginalFilename() == null ? "publication.pdf" : fichier.getOriginalFilename()));
    }

    private String sauvegarderFichierPdf(MultipartFile fichier) {
        validerFichierPdf(fichier);
        try {
            Path repertoire = Paths.get(repertoireUpload).toAbsolutePath().normalize();
            Files.createDirectories(repertoire);

            String original = StringUtils.cleanPath(
                    fichier.getOriginalFilename() == null ? "publication.pdf" : fichier.getOriginalFilename());
            Path destination = repertoire.resolve(UUID.randomUUID() + "_" + original).normalize();
            if (!destination.startsWith(repertoire)) {
                throw new FichierException("Nom de fichier invalide.");
            }
            try (InputStream in = fichier.getInputStream()) {
                Files.copy(in, destination, StandardCopyOption.REPLACE_EXISTING);
            }
            log.info("Fichier PDF sauvegardé : {}", destination);
            return destination.toString();
        } catch (IOException e) {
            throw new FichierException("Échec de la sauvegarde du fichier PDF : " + e.getMessage());
        }
    }

    private void validerFichierPdf(MultipartFile fichier) {
        if (fichier == null || fichier.isEmpty()) {
            throw new FichierException("Le fichier PDF est vide.");
        }
        String contentType = fichier.getContentType();
        if (contentType == null || !contentType.equals("application/pdf")) {
            throw new FichierException("Seuls les fichiers PDF sont acceptés. Type reçu : " + contentType);
        }
        if (fichier.getSize() > 20L * 1024 * 1024) {
            throw new FichierException("Le fichier PDF dépasse la taille maximale autorisée (20 Mo).");
        }
        // Le Content-Type est fourni par le client : on vérifie aussi la signature réelle du fichier.
        try (InputStream in = fichier.getInputStream()) {
            byte[] entete = in.readNBytes(5);
            if (!new String(entete, StandardCharsets.ISO_8859_1).equals("%PDF-")) {
                throw new FichierException("Le fichier n'est pas un PDF valide.");
            }
        } catch (IOException e) {
            throw new FichierException("Lecture du fichier PDF impossible : " + e.getMessage());
        }
    }

    private void supprimerFichier(String chemin) {
        if (!StringUtils.hasText(chemin)) return;
        try {
            Files.deleteIfExists(Paths.get(chemin));
        } catch (IOException e) {
            log.warn("Impossible de supprimer l'ancien fichier PDF : {}", e.getMessage());
        }
    }
}
