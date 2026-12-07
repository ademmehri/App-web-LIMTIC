package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.DomaineImageRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.DomaineSousThemeRepository;
import org.projetweb.projetweb.repository.MasterienRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.projetweb.projetweb.model.enums.Corps;

import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MembrePublicService {

    private final ChercheurRepository chercheurRepository;
    private final DoctorantRepository doctorantRepository;
    private final MasterienRepository masterienRepository;
    private final DomaineRepository domaineRepository;
    private final GradeCorpsService gradeCorpsService;
    private final DomaineSousThemeRepository sousThemeRepository;
    private final DomaineImageRepository imageRepository;

    /**
     * Seules les fiches validées (ou verrouillées après clôture du rapport) sont publiques (BUG-18) : un brouillon
     * ou une fiche soumise reste dans l'administration ; en public elle est introuvable (404).
     */
    public static boolean publique(FormulaireBase f) {
        return f != null && (f.getStatutValidation() == StatutValidation.VALIDE
                || f.getStatutValidation() == StatutValidation.VERROUILLE);
    }

    // ─── Chercheurs ────────────────────────────────────────────────────────

    public List<ChercheurListeDto> listerChercheurs(Long axeId, String grade,
                                                    StatutChercheur statut, Corps corps) {
        return chercheurRepository.findAll().stream()
                .filter(MembrePublicService::publique)
                .filter(c -> axeId == null
                        || c.getDomaines().stream().anyMatch(d -> axeId.equals(d.getId())))
                .filter(c -> grade == null || grade.isBlank() || grade.equalsIgnoreCase(c.getGrade()))
                .filter(c -> statut == null || statut == statutDe(c))
                .filter(c -> corps == null || corps == gradeCorpsService.corpsDe(c.getGrade()))
                .sorted(Comparator.comparing((Chercheur c) -> nomTri(c), String.CASE_INSENSITIVE_ORDER))
                .map(this::versListe)
                .toList();
    }

    /**
     * Tous les chercheurs, quel que soit le statut de leur fiche : listes de choix de l'espace membres (directeur de
     * thèse, encadrant, auteur, intervenant). Une fiche encore en brouillon n'est pas publique, mais son chercheur
     * peut déjà encadrer. Même format que la liste publique, triée de la même façon.
     */
    public List<ChercheurListeDto> listerChercheursDuLabo() {
        return chercheurRepository.findAll().stream()
                .sorted(Comparator.comparing((Chercheur c) -> nomTri(c), String.CASE_INSENSITIVE_ORDER))
                .map(this::versListe)
                .toList();
    }

    public ChercheurDetailDto detailChercheur(Long id) {
        Chercheur c = chercheurRepository.findById(id).filter(MembrePublicService::publique)
                .orElseThrow(() -> new ResourceNotFoundException("Chercheur", id));
        return versDetail(c);
    }

    /**
     * Fiche d'un chercheur au format public, quel que soit le statut de validation : écrans de gestion
     * seulement (par exemple la page Direction, avant la validation de la fiche du directeur).
     */
    public ChercheurDetailDto ficheGestion(Chercheur c) {
        return versDetail(c);
    }

    /** Fiche « liste » d'un chercheur dont la fiche est publique, sinon vide (recherche d'experts). */
    public java.util.Optional<ChercheurListeDto> fichePublique(Chercheur c) {
        return publique(c) ? java.util.Optional.of(versListe(c)) : java.util.Optional.empty();
    }

    public ChercheurDetailDto directeur() {
        Chercheur c = chercheurRepository.findFirstByDirecteurTrue().filter(MembrePublicService::publique)
                .orElseThrow(() -> new ResourceNotFoundException("Aucun directeur n'est défini."));
        return versDetail(c);
    }

    // ─── Doctorants / Mastériens ───────────────────────────────────────────

    public List<DoctorantPublicDto> listerDoctorants(Long directeurId, Long axeId,
                                                     Integer annee, StatutDoctorant statut) {
        return doctorantRepository.findAll().stream()
                .filter(MembrePublicService::publique)
                .filter(d -> directeurId == null
                        || d.getDirecteurs().stream().anyMatch(x -> directeurId.equals(x.getId())))
                .filter(d -> axeId == null || (d.getAxe() != null && axeId.equals(d.getAxe().getId())))
                .filter(d -> annee == null || annee.equals(d.getAnneePremiereInscription()))
                .filter(d -> statut == null || statut == d.getStatut())
                .sorted(Comparator.comparing((Doctorant d) -> d.getNom(), String.CASE_INSENSITIVE_ORDER))
                .map(d -> new DoctorantPublicDto(
                        d.getId(), d.getNom(), d.getPrenom(), d.getPhotoUrl(), d.getSujetThese(),
                        d.getDirecteurs().stream().map(this::simple).toList(),
                        d.getDateInscription(), d.getAnneePremiereInscription(), d.getStatut(),
                        d.getDateSoutenance(), d.getMention(), axeDto(d.getAxe())))
                .toList();
    }

    public List<MasterienPublicDto> listerMasteriens(Long encadrantId, String promotion,
                                                     StatutMasterien statut) {
        return masterienRepository.findAll().stream()
                .filter(MembrePublicService::publique)
                .filter(m -> encadrantId == null
                        || m.getEncadrants().stream().anyMatch(x -> encadrantId.equals(x.getId())))
                .filter(m -> promotion == null || promotion.isBlank()
                        || promotion.equalsIgnoreCase(m.getPromotion()))
                .filter(m -> statut == null || statut == m.getStatut())
                .sorted(Comparator.comparing((Masterien m) -> m.getNom(), String.CASE_INSENSITIVE_ORDER))
                .map(m -> new MasterienPublicDto(
                        m.getId(), m.getNom(), m.getPrenom(), m.getPhotoUrl(), m.getSujetMemoire(),
                        m.getEncadrants().stream().map(this::simple).toList(),
                        m.getPromotion(), m.getStatut(), m.getDateSoutenance(),
                        m.getMention(), axeDto(m.getAxe())))
                .toList();
    }

    // ─── Axes de recherche ─────────────────────────────────────────────────

    public List<AxeDetailDto> listerAxes() {
        return domaineRepository.findAll().stream().map(d -> versAxe(d, false)).toList();
    }

    public AxeDetailDto axe(Long id) {
        return domaineRepository.findById(id)
                .map(d -> versAxe(d, true))
                .orElseThrow(() -> new ResourceNotFoundException("Axe", id));
    }

    // ─── Conversions ───────────────────────────────────────────────────────

    private ChercheurListeDto versListe(Chercheur c) {
        return new ChercheurListeDto(
                c.getId(), nom(c), prenom(c), c.getGrade(),
                gradeCorpsService.corpsDe(c.getGrade()),
                c.getSpecialite(), c.getPhotoUrl(), statutDe(c),
                nomEtablissement(c.getEtablissement()), axes(c.getDomaines()),
                c.getOrcid(), c.getGoogleScholarUrl(), c.getResearchGateUrl(), c.getLinkedinUrl());
    }

    private ChercheurDetailDto versDetail(Chercheur c) {
        List<EncadrementDto> doctorants = doctorantRepository.findByDirecteurs_Id(c.getId()).stream()
                .filter(MembrePublicService::publique)
                .map(d -> new EncadrementDto(d.getId(),
                        nomComplet(d.getNom(), d.getPrenom()), d.getSujetThese(), d.getStatut().name()))
                .toList();
        List<EncadrementDto> masteriens = masterienRepository.findByEncadrants_Id(c.getId()).stream()
                .filter(MembrePublicService::publique)
                .map(m -> new EncadrementDto(m.getId(),
                        nomComplet(m.getNom(), m.getPrenom()), m.getSujetMemoire(), m.getStatut().name()))
                .toList();

        return new ChercheurDetailDto(
                c.getId(), nom(c), prenom(c), c.getGrade(),
                gradeCorpsService.corpsDe(c.getGrade()),
                c.getSpecialite(), c.getBureau(),
                c.getCompte() != null ? c.getCompte().getEmail() : null,
                c.getTelephone(), c.getPhotoUrl(), statutDe(c),
                nomEtablissement(c.getEtablissement()), c.getBiographie(),
                c.getOrcid(), c.getGoogleScholarUrl(), c.getResearchGateUrl(), c.getLinkedinUrl(),
                c.getMotDuDirecteur(), axes(c.getDomaines()), doctorants, masteriens);
    }

    private AxeDetailDto versAxe(Domaine d, boolean complet) {
        List<MembreSimpleDto> responsables = d.getResponsables().stream().filter(MembrePublicService::publique)
                .map(this::simple).toList();
        List<MembreSimpleDto> membres = chercheurRepository.findByDomainesContaining(d).stream()
                .filter(MembrePublicService::publique).map(this::simple).toList();
        if (!complet) {
            return new AxeDetailDto(d.getId(), d.getNom(), d.getDescription(), responsables, membres, d.getAcronyme(),
                    d.getImagePrincipaleUrl(), d.getImageSecondaireUrl(), null, null, List.of(), List.of());
        }
        AxeDetailDto.PhraseForte phrase = d.getPhraseForte() == null || d.getPhraseForte().isBlank() ? null
                : new AxeDetailDto.PhraseForte(d.getPhraseForte(), lignes(d.getMotsEnValeur()));
        List<AxeDetailDto.SousTheme> themes = sousThemeRepository.findByDomaineIdOrderByOrdreAsc(d.getId()).stream()
                .map(t -> new AxeDetailDto.SousTheme(t.getId(), t.getSlug(), t.getIntitule(), t.getDescription(),
                        lignes(t.getMotsCles()), t.getOrdre()))
                .toList();
        List<AxeDetailDto.Image> galerie = imageRepository.findByDomaineIdOrderByOrdreAsc(d.getId()).stream()
                .map(i -> new AxeDetailDto.Image(i.getId(), i.getUrl(), i.getAlt(), i.getTitre(), i.getAnnee(),
                        i.getLegende(), i.getOrdre()))
                .toList();
        return new AxeDetailDto(d.getId(), d.getNom(), d.getDescription(), responsables, membres, d.getAcronyme(),
                d.getImagePrincipaleUrl(), d.getImageSecondaireUrl(), d.getPresentation(), phrase, themes, galerie);
    }

    /** Valeurs enregistrées une par ligne. */
    static List<String> lignes(String valeur) {
        if (valeur == null || valeur.isBlank()) return List.of();
        return valeur.lines().map(String::trim).filter(l -> !l.isEmpty()).toList();
    }

    private MembreSimpleDto simple(Chercheur c) {
        return new MembreSimpleDto(c.getId(), nomComplet(nom(c), prenom(c)));
    }

    private List<DomaineSimpleDto> axes(List<Domaine> domaines) {
        return domaines.stream().map(this::axeDto).toList();
    }

    private DomaineSimpleDto axeDto(Domaine d) {
        return d == null ? null : new DomaineSimpleDto(d.getId(), d.getNom(), d.getDescription());
    }

    private StatutChercheur statutDe(Chercheur c) {
        return c.getStatut() != null ? c.getStatut() : StatutChercheur.ACTIF;
    }

    private String nomEtablissement(Etablissement e) {
        return e == null ? null : e.getNom();
    }

    private String nom(Chercheur c) {
        return c.getCompte() != null ? c.getCompte().getNom() : null;
    }

    private String prenom(Chercheur c) {
        return c.getCompte() != null ? c.getCompte().getPrenom() : null;
    }

    private String nomTri(Chercheur c) {
        String n = nom(c);
        return n == null ? "" : n;
    }

    private String nomComplet(String nom, String prenom) {
        String n = nom == null ? "" : nom.toUpperCase();
        String p = prenom == null ? "" : prenom;
        return (n + " " + p).trim();
    }
}