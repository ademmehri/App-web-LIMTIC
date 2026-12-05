package org.projetweb.projetweb.service.rapport;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Responsable;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.*;
import org.projetweb.projetweb.dto.SiteDtos.ParametresDtos;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.enums.CategorieMembre;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.*;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.repository.rapport.LigneRapportRepository;
import org.projetweb.projetweb.service.GradeCorpsService;
import org.projetweb.projetweb.service.PublicationDetailsService;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.rapport.Rubriques.Rubrique;
import org.projetweb.projetweb.service.site.ParametresService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Lignes des 18 rubriques pour une année, construites à partir des données du site (fiches d'Iheb,
 * publications, événements, conventions et projets de Brahim) et des formulaires propres au rapport.
 * L'état de chaque ligne est celui de l'enregistrement ({@link FormulaireBase}) ; les données du site sans
 * cycle de validation reçoivent une {@link LigneRapport} par année, créée à la première lecture (jamais
 * après la clôture).
 * <p>
 * Appartenance à l'année : l'année de référence ({@code anneeReference}) pour les enregistrements
 * {@link FormulaireBase} (celle que verrouille la clôture), filtrée comme indiqué dans la configuration ;
 * la date de l'élément pour les publications, événements, conventions et projets.
 */
@Service
@Transactional
public class LignesRapportService {

    public static final String SYSTEME = "systeme";

    /** F9 : chapitres d'ouvrage tirés des publications de type CHAPITRE ; le récapitulatif II-3 est calculé. */
    public static final boolean CHAPITRES_DISPONIBLES = true;

    @PersistenceContext
    private EntityManager em;

    private final WorkflowService workflow;
    private final LigneRapportRepository lignes;
    private final CampagneRapportRepository campagnes;
    private final CompteRepository comptes;
    private final GradeCorpsService gradeCorps;
    private final ParametresService parametres;
    private final HistoriqueLignes historique;

    public LignesRapportService(WorkflowService workflow, LigneRapportRepository lignes,
                                CampagneRapportRepository campagnes, CompteRepository comptes,
                                GradeCorpsService gradeCorps, ParametresService parametres,
                                HistoriqueLignes historique) {
        this.workflow = workflow;
        this.lignes = lignes;
        this.campagnes = campagnes;
        this.comptes = comptes;
        this.gradeCorps = gradeCorps;
        this.parametres = parametres;
        this.historique = historique;
    }

    /** Ligne interne : l'enregistrement qui porte l'état, et ce que le tableau du rapport affiche. */
    public record Source(String code, FormulaireBase entite, String intitule, Map<String, String> cellules,
                         Map<String, String> valeurs, Origine origine, PieceJointe pieceJointe, Personne personne,
                         String axe) {

        public String id() {
            return WorkflowService.categorieDe(entite) + "-" + entite.getId();
        }

        public String categorie() {
            return WorkflowService.categorieDe(entite);
        }
    }

    /** Caches d'un calcul (noms des comptes, dates de l'historique, auteur). */
    public final class Contexte {
        final int annee;
        final Compte moi;
        private final Map<String, String> noms = new HashMap<>();
        private final Map<String, List<EvenementLigne>> evenements;

        Contexte(int annee, Compte moi) {
            this.annee = annee;
            this.moi = moi;
            this.evenements = historique.annee(annee).stream()
                    .collect(Collectors.groupingBy(e -> e.getCategorie() + "-" + e.getRefId()));
        }

        public List<EvenementLigne> evenementsAnnee() {
            return evenements.values().stream().flatMap(List::stream).toList();
        }

        public List<EvenementLigne> evenements(String id) {
            return evenements.getOrDefault(id, List.of());
        }

        public LocalDateTime dernier(String id, EvenementLigne.Type type) {
            List<EvenementLigne> l = evenements(id);
            for (int i = l.size() - 1; i >= 0; i--) if (l.get(i).getType() == type) return l.get(i).getDate();
            return null;
        }

        public String nom(String email) {
            if (email == null || SYSTEME.equalsIgnoreCase(email)) return "Système";
            return noms.computeIfAbsent(email.toLowerCase(Locale.ROOT), e -> comptes.findByEmail(email)
                    .map(JournalRapport::nomAffiche).orElse(email));
        }

        public boolean mienne(FormulaireBase f) {
            return moi != null && workflow.estAuteur(f, moi);
        }
    }

    public Contexte contexte(int annee, Compte moi) {
        return new Contexte(annee, moi);
    }

    // ─── Lecture ───────────────────────────────────────────────────────────

    public CampagneRapport campagne(int annee) {
        return campagnes.findByAnnee(annee)
                .orElseThrow(() -> new ResourceNotFoundException("Aucune campagne pour l'année " + annee + "."));
    }

    /** Lignes d'une rubrique, dans l'ordre d'affichage. */
    public List<Source> sources(int annee, String code) {
        Rubrique r = Rubriques.exiger(code);
        boolean creer = campagnes.findByAnnee(annee).map(c -> c.getEtape() != EtapeCampagne.CLOTUREE).orElse(false);
        return switch (r.code()) {
            case "F1" -> identite(annee, creer);
            case "F2" -> parAnnee(ResumeRapport.class, annee).stream().map(this::resume).toList();
            case "F3" -> chercheurs(annee);
            case "F4" -> doctorants(annee);
            case "F5" -> cadres(annee);
            case "F6" -> masteriens(annee);
            case "F7" -> publications(annee, creer);
            case "F8" -> ouvrages(annee, creer);
            case "F9" -> chapitres(annee, creer);
            case "F10" -> parAnnee(Brevet.class, annee).stream().map(this::brevet).toList();
            case "F11" -> parAnnee(ObtentionVegetale.class, annee).stream().map(this::obtention).toList();
            case "F12" -> parAnnee(Habilitation.class, annee).stream().map(this::habilitation).toList();
            case "F13" -> parAnnee(These.class, annee).stream().map(this::these).toList();
            case "F14" -> parAnnee(MasterSoutenu.class, annee).stream().map(this::masterSoutenu).toList();
            case "F15" -> evenements(annee, creer);
            case "F16" -> conventions(annee, creer);
            case "F17" -> projets(annee, creer);
            case "F18" -> parAnnee(BudgetRapport.class, annee).stream().map(this::budget).toList();
            default -> List.of();
        };
    }

    /** Toutes les rubriques, dans l'ordre du document. */
    public Map<String, List<Source>> toutes(int annee) {
        Map<String, List<Source>> out = new LinkedHashMap<>();
        for (String code : Rubriques.ORDRE) out.put(code, sources(annee, code));
        return out;
    }

    /** Ligne d'identifiant {categorie}-{id} appartenant à l'année ; 404 sinon. */
    public Source trouver(int annee, String id) {
        int i = id == null ? -1 : id.lastIndexOf('-');
        if (i <= 0) throw new ResourceNotFoundException("Ligne introuvable : " + id);
        String categorie = id.substring(0, i);
        long ref;
        try {
            ref = Long.parseLong(id.substring(i + 1));
        } catch (NumberFormatException e) {
            throw new ResourceNotFoundException("Ligne introuvable : " + id);
        }
        if (!WorkflowService.categorieConnue(categorie)) throw new ResourceNotFoundException("Ligne introuvable : " + id);
        FormulaireBase f = workflow.trouver(categorie, ref);
        if (!Objects.equals(f.getAnneeReference(), annee)) {
            throw new ResourceNotFoundException("La ligne " + id + " n'appartient pas au rapport " + annee + ".");
        }
        String code = f instanceof LigneRapport l ? l.getSection() : Rubriques.toutes().stream()
                .filter(r -> r.categorie().equals(categorie)).map(Rubrique::code).findFirst().orElseThrow();
        return sources(annee, code).stream().filter(s -> s.id().equals(id)).findFirst()
                .orElseThrow(() -> new ResourceNotFoundException(
                        "La ligne " + id + " ne figure pas dans la rubrique " + code + " du rapport " + annee + "."));
    }

    // ─── États et compteurs ────────────────────────────────────────────────

    /** État affiché : un brouillon avec motif de rejet est « REJETE ». */
    public static String etat(FormulaireBase f) {
        StatutValidation s = f.getStatutValidation() == null ? StatutValidation.BROUILLON : f.getStatutValidation();
        if (s == StatutValidation.BROUILLON && f.getMotifRejet() != null) return "REJETE";
        return s.name();
    }

    public Ligne ligne(Source s, Contexte ctx) {
        FormulaireBase f = s.entite();
        String id = s.id();
        List<EvenementLigne> ev = ctx.evenements(id);
        LocalDateTime creeLe = ev.stream().filter(e -> e.getType() == EvenementLigne.Type.CREE)
                .map(EvenementLigne::getDate).findFirst().orElseGet(() -> dateCreation(f));
        String etat = etat(f);
        return new Ligne(id, s.code(), s.intitule(), cinMasque(s.cellules()), cinMasque(s.valeurs()), etat, ctx.nom(f.getCreePar()), creeLe,
                "SOUMIS".equals(etat) ? ctx.dernier(id, EvenementLigne.Type.SOUMIS) : null,
                f.getValidePar() == null ? null : ctx.nom(f.getValidePar()), f.getValideLe(),
                "REJETE".equals(etat) ? f.getMotifRejet() : null, ctx.mienne(f), s.origine(), s.pieceJointe(),
                ctx.annee);
    }

    /**
     * Les lignes renvoyées par l'API portent le CIN masqué (« •••• 1234 ») pour tout le monde ; le CIN en
     * clair n'apparaît que dans l'aperçu ou le Word « avec CIN », réservés au directeur (ConstructeurDocument).
     */
    static Map<String, String> cinMasque(Map<String, String> m) {
        if (m == null || m.keySet().stream().noneMatch(DonneesAudit::cleCin)) return m;
        Map<String, String> out = new LinkedHashMap<>(m);
        out.replaceAll((k, v) -> DonneesAudit.cleCin(k) ? DonneesAudit.masquerCin(v) : v);
        return out;
    }

    public Enregistrement enregistrement(Source s, Contexte ctx) {
        Ligne l = ligne(s, ctx);
        return new Enregistrement(l.id(), l.code(), l.intitule(), s.personne(), s.axe(), l.auteur(), l.etat(),
                l.creeLe(), l.soumisLe(), l.valideLe(), l.motif(), l.mienne(), l.validePar(), l.pieceJointe());
    }

    public List<Evenement> historique(Source s) {
        return historique.de(s.categorie(), s.entite().getId()).stream()
                .map(e -> new Evenement(e.getType().name(), e.getDate(), e.getAuteur(), e.getMotif())).toList();
    }

    /** Compteurs par rubrique ; {@code mesLignes} : lignes dont le compte est l'auteur. */
    public ProgressionRapport progression(int annee, Compte moi) {
        CampagneRapport c = campagne(annee);
        Contexte ctx = contexte(annee, moi);
        List<Progression> out = new ArrayList<>();
        toutes(annee).forEach((code, liste) -> out.add(progression(c, code, liste, ctx)));
        return new ProgressionRapport(annee, out);
    }

    public Progression progression(CampagneRapport c, String code, List<Source> liste, Contexte ctx) {
        long validees = 0, soumises = 0, brouillons = 0, rejetees = 0, miens = 0;
        LocalDateTime maj = null;
        for (Source s : liste) {
            switch (etat(s.entite())) {
                case "VALIDE", "VERROUILLE" -> validees++;
                case "SOUMIS" -> soumises++;
                case "REJETE" -> rejetees++;
                default -> brouillons++;
            }
            if (ctx.mienne(s.entite())) miens++;
            for (EvenementLigne e : ctx.evenements(s.id())) {
                if (maj == null || e.getDate().isAfter(maj)) maj = e.getDate();
            }
        }
        Optional<RubriqueCampagne> rc = c.rubrique(code);
        Responsable resp = rc.filter(r -> r.getResponsableNom() != null)
                .map(r -> new Responsable(r.getResponsableNom(), r.getResponsableSlug())).orElse(null);
        return new Progression(code, liste.size(), validees, soumises, brouillons, rejetees,
                rc.map(RubriqueCampagne::isNeant).orElse(false), resp, miens, maj);
    }

    // ─── Sources ───────────────────────────────────────────────────────────

    private <T extends FormulaireBase> List<T> parAnnee(Class<T> cls, int annee) {
        return em.createQuery("select f from " + cls.getSimpleName() + " f where f.anneeReference = :a order by f.id", cls)
                .setParameter("a", annee).getResultList();
    }

    private List<Source> identite(int annee, boolean creer) {
        ParametresDtos.Identite i = parametres.identite();
        ParametresDtos.Contact contact = parametres.contact();
        String chef = em.createQuery("select c from Chercheur c where c.directeur = true", Chercheur.class)
                .getResultList().stream().findFirst().map(c -> nom(c.getCompte())).orElse(null);
        Map<String, String> cel = cellules(
                "denomination", i.nom(), "code", i.code(), "etablissement", i.etablissement(),
                "universite", i.universite(), "chef", chef, "telephone", contact.telephone(),
                "email", contact.email(), "adresse", contact.adresse());
        return lignesSite(annee, "F1", List.of(0L), creer, x -> SYSTEME).stream()
                .map(l -> src("F1", l, "Identité de la structure", cel, null,
                        new Origine("Paramètres généraux", "/admin/parametres/general", 0), null, null, null))
                .toList();
    }

    private Source resume(ResumeRapport r) {
        Map<String, String> v = cellules("historique", r.getHistorique(), "thematiques", r.getThematiques(),
                "bilan", r.getBilan());
        return src("F2", r, "Résumé " + r.getAnneeReference(), v, v, null, null, null, null);
    }

    private List<Source> chercheurs(int annee) {
        List<Source> out = new ArrayList<>();
        for (Chercheur c : parAnnee(Chercheur.class, annee)) {
            if (c.getStatut() != null && c.getStatut() != StatutChercheur.ACTIF) continue;
            if (c.getCategorie() != null && c.getCategorie() != CategorieMembre.ENSEIGNANT_CHERCHEUR) continue;
            Corps corps = gradeCorps.corpsDe(c.getGrade());
            String nom = nom(c.getCompte());
            out.add(src("F3", c, "Enseignant-chercheur : " + nom,
                    cellules("nom", nom, "grade", c.getGrade(), "corps", corps == null ? null : corps.name(),
                            "etablissement", etab(c.getEtablissement()), "universite", univ(c.getEtablissement())),
                    null, new Origine("Chercheurs", "/admin/chercheurs", c.getId()), null,
                    new Personne(nom, c.getPhotoUrl()), null));
        }
        return out;
    }

    private List<Source> doctorants(int annee) {
        LocalDate debut = LocalDate.of(annee, 1, 1);
        List<Source> out = new ArrayList<>();
        for (Doctorant d : parAnnee(Doctorant.class, annee)) {
            if (d.getStatut() == StatutDoctorant.ABANDON) continue;
            if (d.getDateSoutenance() != null && d.getDateSoutenance().isBefore(debut)) continue;
            String nom = nom(d.getPrenom(), d.getNom());
            out.add(src("F4", d, "Doctorant : " + nom,
                    cellules("nom", nom, "cin", d.getCin(), "etablissement", etab(d.getEtablissement()),
                            "universite", univ(d.getEtablissement())),
                    null, new Origine("Doctorants", "/admin/doctorants", d.getId()), null,
                    new Personne(nom, d.getPhotoUrl()), d.getAxe() == null ? null : d.getAxe().getNom()));
        }
        return out;
    }

    private List<Source> cadres(int annee) {
        LocalDate fin = LocalDate.of(annee, 12, 31);
        List<Source> out = new ArrayList<>();
        for (CadreEquivalent c : parAnnee(CadreEquivalent.class, annee)) {
            if (c.getDateSortie() != null && c.getDateSortie().isBefore(fin)) continue;
            String nom = nom(c.getPrenom(), c.getNom());
            out.add(src("F5", c, "Cadre : " + nom,
                    cellules("nom", nom, "cin", c.getCin(), "grade", c.getGrade(),
                            "etablissement", etab(c.getEtablissement()), "recrutement", iso(c.getDateEntree())),
                    null, new Origine("Cadres équivalents assistant", "/admin/cadres", c.getId()), null,
                    new Personne(nom, c.getPhotoUrl()), null));
        }
        return out;
    }

    private List<Source> masteriens(int annee) {
        LocalDate debut = LocalDate.of(annee, 1, 1);
        List<Source> out = new ArrayList<>();
        for (Masterien m : parAnnee(Masterien.class, annee)) {
            if (m.getStatut() == StatutMasterien.DIPLOME && m.getDateSoutenance() != null
                    && m.getDateSoutenance().isBefore(debut)) continue;
            String nom = nom(m.getPrenom(), m.getNom());
            out.add(src("F6", m, "Mastérien : " + nom,
                    cellules("nom", nom, "cin", m.getCin(), "etablissement", etab(m.getEtablissement()),
                            "universite", univ(m.getEtablissement()), "encadrant", noms(m.getEncadrants())),
                    null, new Origine("Mastériens", "/admin/masteriens", m.getId()), null,
                    new Personne(nom, m.getPhotoUrl()), m.getAxe() == null ? null : m.getAxe().getNom()));
        }
        return out;
    }

    /** Rubrique d'une publication selon son type : F7 (articles, communications), F8 (ouvrages), F9 (chapitres). */
    public static String rubriqueDe(Publication p) {
        if (p.getType() == null) return "F7"; // publications saisies avant le modèle bibliographique
        return switch (p.getType()) {
            case REVUE, CONFERENCE_INTERNATIONALE, CONFERENCE_NATIONALE -> "F7";
            case OUVRAGE -> "F8";
            case CHAPITRE -> "F9";
            case RAPPORT_TECHNIQUE -> null; // hors rapport d'activité
        };
    }

    /** Publications validées de l'année rangées dans la rubrique (par id). */
    private Map<Long, Publication> publicationsDe(int annee, String rubrique) {
        Map<Long, Publication> parId = new LinkedHashMap<>();
        em.createQuery("select p from Publication p where p.anneePublication = :a and p.statut = :s order by p.id",
                        Publication.class).setParameter("a", annee).setParameter("s", Publication.StatutPublication.PUBLIEE)
                .getResultList().stream().filter(p -> rubrique.equals(rubriqueDe(p))).forEach(p -> parId.put(p.getId(), p));
        return parId;
    }

    private static PieceJointe pdf(Publication p) {
        return p.getCheminFichierPdf() == null ? null : new PieceJointe(
                p.getNomFichierPdf() == null ? "publication.pdf" : p.getNomFichierPdf(),
                "/api/publications/" + p.getId() + "/pdf");
    }

    private static Origine originePublication(Publication p) {
        return new Origine("Publications", "/admin/publications", p.getId());
    }

    /** F7 : articles de revue et communications ; revue ou conférence, indexation (bases et quartile ou rang). */
    private List<Source> publications(int annee, boolean creer) {
        Map<Long, Publication> parId = publicationsDe(annee, "F7");
        return lignesSite(annee, "F7", parId.keySet(), creer,
                id -> email(parId.get(id).getCompte())).stream().map(l -> {
            Publication p = parId.get(l.getRefId());
            return src("F7", l, "Publication : " + p.getTitre(),
                    cellules("auteurs", PublicationDetailsService.auteursTexte(p), "titre", p.getTitre(),
                            "revue", PublicationDetailsService.venue(p),
                            "annee", String.valueOf(p.getAnneePublication()),
                            "indexation", PublicationDetailsService.indexationTexte(p), "doi", p.getDoi()),
                    null, originePublication(p), pdf(p), null, axePrincipal(p));
        }).toList();
    }

    /** F8 : ouvrages saisis dans le rapport, puis publications validées de type OUVRAGE. */
    private List<Source> ouvrages(int annee, boolean creer) {
        List<Source> out = new ArrayList<>(parAnnee(Ouvrage.class, annee).stream().map(this::ouvrage).toList());
        Map<Long, Publication> parId = publicationsDe(annee, "F8");
        lignesSite(annee, "F8", parId.keySet(), creer, id -> email(parId.get(id).getCompte())).forEach(l -> {
            Publication p = parId.get(l.getRefId());
            out.add(src("F8", l, "Ouvrage : " + p.getTitre(),
                    cellules("titre", p.getTitre(), "auteurs", PublicationDetailsService.auteursTexte(p),
                            "editeur", p.getEditeur(), "edition", p.getVolume(),
                            "annee", String.valueOf(p.getAnneePublication()), "isbn", p.getIsbn()),
                    null, originePublication(p), pdf(p), null, axePrincipal(p)));
        });
        return out;
    }

    /** F9 : chapitres d'ouvrage (publications validées de type CHAPITRE). */
    private List<Source> chapitres(int annee, boolean creer) {
        Map<Long, Publication> parId = publicationsDe(annee, "F9");
        return lignesSite(annee, "F9", parId.keySet(), creer,
                id -> email(parId.get(id).getCompte())).stream().map(l -> {
            Publication p = parId.get(l.getRefId());
            return src("F9", l, "Chapitre : " + p.getTitre(),
                    cellules("auteurs", PublicationDetailsService.auteursTexte(p), "titre", p.getTitre(),
                            "ouvrage", p.getOuvrage(), "editeur", p.getEditeur(),
                            "annee", String.valueOf(p.getAnneePublication())),
                    null, originePublication(p), pdf(p), null, axePrincipal(p));
        }).toList();
    }

    private static String axePrincipal(Publication p) {
        return p.getAxes().stream().min(Comparator.comparing(Domaine::getId)).map(Domaine::getNom).orElse(null);
    }

    private Source ouvrage(Ouvrage o) {
        Map<String, String> v = cellules("titre", o.getTitre(), "auteurs", o.getAuteurs(), "editeur", o.getEditeur(),
                "edition", o.getEdition(), "annee", o.getAnnee() == null ? null : o.getAnnee().toString(),
                "isbn", o.getIsbn());
        return src("F8", o, "Ouvrage : " + nz(o.getTitre()), v, v, null, null, null, null);
    }

    private Source brevet(Brevet b) {
        Map<String, String> v = cellules("titre", b.getTitre(), "inventeurs", b.getInventeurs(),
                "numero", b.getNumero(), "date", iso(b.getDate()), "office", b.getOffice(), "statut", b.getStatut());
        return src("F10", b, "Brevet : " + nz(b.getTitre()), v, v, null, null, null, null);
    }

    private Source obtention(ObtentionVegetale o) {
        Map<String, String> v = cellules("denomination", o.getDenomination(), "espece", o.getEspece(),
                "obtenteurs", o.getObtenteurs(), "numero", o.getNumero(), "date", iso(o.getDate()));
        return src("F11", o, "Obtention végétale : " + nz(o.getDenomination()), v, v, null, null, null, null);
    }

    private Source habilitation(Habilitation h) {
        String nom = h.getTitulaire() == null ? null : nom(h.getTitulaire().getCompte());
        String type = h.getNature() == null ? null : switch (h.getNature()) {
            case HABILITATION -> "Habilitation universitaire";
            case AGREGATION_HU -> "Agrégation";
        };
        Map<String, String> v = cellules("chercheur", nom, "type", type,
                "date", h.getAnneeSoutenance() == null ? null : h.getAnneeSoutenance().toString(),
                "etablissement", h.getTitulaire() == null ? null : etab(h.getTitulaire().getEtablissement()));
        return src("F12", h, "Habilitation : " + nz(nom), v, v, null, null,
                nom == null ? null : new Personne(nom, h.getTitulaire().getPhotoUrl()), null);
    }

    private Source these(These t) {
        Doctorant d = t.getDoctorant();
        String nom = d == null ? null : nom(d.getPrenom(), d.getNom());
        String soutenance = t.getDateSoutenance() != null ? iso(t.getDateSoutenance())
                : t.getAnneeSoutenance() == null ? null : t.getAnneeSoutenance().toString();
        return src("F13", t, "Thèse : " + nz(nom),
                cellules("nom", nom, "sujet", t.getTitre() != null ? t.getTitre() : t.getSujet(),
                        "directeurs", noms(t.getEncadrants()), "soutenance", soutenance,
                        "etablissement", d == null ? null : etab(d.getEtablissement())),
                null, new Origine("Thèses", "/admin/theses", t.getId()), null,
                nom == null ? null : new Personne(nom, d.getPhotoUrl()), d == null || d.getAxe() == null ? null : d.getAxe().getNom());
    }

    private Source masterSoutenu(MasterSoutenu m) {
        Masterien e = m.getEtudiant();
        String nom = e == null ? null : nom(e.getPrenom(), e.getNom());
        String soutenance = m.getDateSoutenance() != null ? iso(m.getDateSoutenance())
                : m.getAnneeSoutenance() == null ? null : m.getAnneeSoutenance().toString();
        return src("F14", m, "Mastère : " + nz(nom),
                cellules("nom", nom, "sujet", m.getSujet(), "encadrant", noms(m.getEncadrants()),
                        "soutenance", soutenance, "etablissement", e == null ? null : etab(e.getEtablissement())),
                null, new Origine("Mastères soutenus", "/admin/masteres-soutenus", m.getId()), null,
                nom == null ? null : new Personne(nom, e.getPhotoUrl()), null);
    }

    private List<Source> evenements(int annee, boolean creer) {
        Map<Long, Event> parId = new LinkedHashMap<>();
        em.createQuery("select e from Event e where e.startDate >= :d and e.startDate < :f order by e.startDate", Event.class)
                .setParameter("d", LocalDate.of(annee, 1, 1).atStartOfDay())
                .setParameter("f", LocalDate.of(annee + 1, 1, 1).atStartOfDay())
                .getResultList().forEach(e -> parId.put(e.getId(), e));
        return lignesSite(annee, "F15", parId.keySet(), creer, id -> email(parId.get(id).getAuthor())).stream().map(l -> {
            Event e = parId.get(l.getRefId());
            return src("F15", l, "Événement : " + e.getTitle(),
                    cellules("intitule", e.getTitle(), "type", typeEvenement(e.getType()),
                            "date", e.getStartDate() == null ? null : iso(e.getStartDate().toLocalDate()),
                            "lieu", e.getLocation()),
                    null, new Origine("Événements", "/admin/evenements", e.getId()), null, null, null);
        }).toList();
    }

    private List<Source> conventions(int annee, boolean creer) {
        LocalDate debut = LocalDate.of(annee, 1, 1), fin = LocalDate.of(annee, 12, 31);
        Map<Long, Convention> parId = new LinkedHashMap<>();
        for (Convention c : em.createQuery("select c from Convention c order by c.id", Convention.class).getResultList()) {
            boolean commencee = c.getDateDebut() != null ? !c.getDateDebut().isAfter(fin)
                    : c.getAnnee() != null && c.getAnnee() <= annee;
            boolean enCours = c.getDateFin() == null || !c.getDateFin().isBefore(debut);
            if (commencee && enCours) parId.put(c.getId(), c);
        }
        return lignesSite(annee, "F16", parId.keySet(), creer, id -> SYSTEME).stream().map(l -> {
            Convention c = parId.get(l.getRefId());
            String url = c.getFichierPdfPath() == null ? null : "/api/moderateur/conventions/" + c.getId() + "/pdf";
            Map<String, String> v = cellules("annee", c.getAnnee() == null ? null : c.getAnnee().toString(),
                    "reference", c.getReference(), "type", c.getType(), "partenaire", c.getPartenaire(),
                    "pays", c.getPays(), "objet", c.getObjet(), "debut", iso(c.getDateDebut()),
                    "fin", iso(c.getDateFin()), "fichier", url);
            return src("F16", l, "Convention : " + nz(c.getPartenaire() != null ? c.getPartenaire() : c.getReference()),
                    v, v, null, url == null ? null : new PieceJointe(
                            c.getFichierPdfName() == null ? "convention.pdf" : c.getFichierPdfName(), url), null, null);
        }).toList();
    }

    private List<Source> projets(int annee, boolean creer) {
        LocalDate debut = LocalDate.of(annee, 1, 1), fin = LocalDate.of(annee, 12, 31);
        Map<Long, Project> parId = new LinkedHashMap<>();
        for (Project p : em.createQuery("select p from Project p order by p.id", Project.class).getResultList()) {
            if (!p.estPublie()) continue; // en attente de validation ou rejeté
            if (p.getStartDate() == null || p.getStartDate().isAfter(fin)) continue;
            if (p.getEndDate() != null && p.getEndDate().isBefore(debut)) continue;
            parId.put(p.getId(), p);
        }
        return lignesSite(annee, "F17", parId.keySet(), creer, id -> {
            Long auteur = parId.get(id).getAuteurId();
            return auteur == null ? SYSTEME : comptes.findById(auteur).map(Compte::getEmail).orElse(SYSTEME);
        }).stream().map(l -> {
            Project p = parId.get(l.getRefId());
            return src("F17", l, "Projet : " + nz(p.getTitle()),
                    cellules("intitule", p.getTitle(), "acronyme", p.getAcronyme(), "coordinateur", p.getCoordinator(),
                            "financement", financement(p), "debut", iso(p.getStartDate()), "fin", iso(p.getEndDate())),
                    null, new Origine("Projets", "/admin/projets", p.getId()), null, null, p.getResearchAxis());
        }).toList();
    }

    /** Financeur et programme du projet (« PRF · Programme national »), sans doublon. */
    private static String financement(Project p) {
        List<String> parts = new ArrayList<>();
        if (p.getFunder() != null && !p.getFunder().isBlank()) parts.add(p.getFunder().trim());
        if (p.getProgramme() != null && !p.getProgramme().isBlank() && !parts.contains(p.getProgramme().trim())) parts.add(p.getProgramme().trim());
        return parts.isEmpty() ? null : String.join(" · ", parts);
    }

    private Source budget(BudgetRapport b) {
        BigDecimal alloue = BigDecimal.ZERO, engage = BigDecimal.ZERO;
        for (LigneBudget l : b.getLignes()) {
            if (l.getAlloue() != null) alloue = alloue.add(l.getAlloue());
            if (l.getEngage() != null) engage = engage.add(l.getEngage());
        }
        int n = b.getLignes().size();
        return src("F18", b, "Budget " + b.getAnneeReference(),
                cellules("rubrique", n + (n > 1 ? " rubriques" : " rubrique"), "alloue", alloue.toPlainString(),
                        "engage", engage.toPlainString(), "reliquat", alloue.subtract(engage).toPlainString()),
                null, null, null, null, null);
    }

    /**
     * Lignes du rapport des éléments du site : celles qui existent, plus une nouvelle ligne (brouillon) par
     * élément qui n'en a pas encore, sauf après la clôture. L'ordre suit {@code refs}.
     */
    private List<LigneRapport> lignesSite(int annee, String section, Collection<Long> refs, boolean creer,
                                          Function<Long, String> auteur) {
        Map<Long, LigneRapport> existantes = lignes.findByAnneeReferenceAndSection(annee, section).stream()
                .collect(Collectors.toMap(LigneRapport::getRefId, l -> l, (a, b) -> a));
        List<LigneRapport> out = new ArrayList<>();
        for (Long ref : refs) {
            LigneRapport l = existantes.get(ref);
            if (l == null && creer) {
                String par = auteur.apply(ref);
                l = lignes.save(new LigneRapport(annee, section, ref, par == null ? SYSTEME : par));
            }
            if (l != null) out.add(l);
        }
        return out;
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    private static Source src(String code, FormulaireBase f, String intitule, Map<String, String> cellules,
                              Map<String, String> valeurs, Origine origine, PieceJointe pj, Personne personne,
                              String axe) {
        return new Source(code, f, intitule, cellules, valeurs, origine, pj, personne, axe);
    }

    /** Cellules dans l'ordre des colonnes (les valeurs nulles sont conservées). */
    static Map<String, String> cellules(String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            String v = kv[i + 1];
            m.put(kv[i], v == null || v.isBlank() ? null : v.trim());
        }
        return m;
    }

    private static String nom(Compte c) {
        if (c == null) return null;
        return nom(c.getPrenom(), c.getNom());
    }

    private static String nom(String prenom, String nom) {
        String s = ((prenom == null ? "" : prenom) + " " + (nom == null ? "" : nom)).trim();
        return s.isEmpty() ? null : s;
    }

    private static String noms(List<Chercheur> l) {
        if (l == null || l.isEmpty()) return null;
        return l.stream().map(c -> nom(c.getCompte())).filter(Objects::nonNull).collect(Collectors.joining(", "));
    }

    private static String email(Compte c) {
        return c == null ? SYSTEME : c.getEmail();
    }

    private static String etab(Etablissement e) {
        return e == null ? null : e.getNom();
    }

    private static String univ(Etablissement e) {
        return e == null ? null : e.getUniversite();
    }

    private static String iso(LocalDate d) {
        return d == null ? null : d.toString();
    }

    private static String nz(String s) {
        return s == null || s.isBlank() ? "(sans titre)" : s;
    }

    private static String typeEvenement(Event.EventType t) {
        if (t == null) return null;
        return switch (t) {
            case CONFERENCE -> "Conférence";
            case JOURNEE_SCIENTIFIQUE -> "Journée scientifique";
            case SEMINAIRE -> "Séminaire";
            case ATELIER -> "Atelier";
        };
    }

    /** Date de création de l'enregistrement (champ {@code dateCreation} commun aux entités), sinon {@code null}. */
    private static LocalDateTime dateCreation(FormulaireBase f) {
        try {
            Object v = f.getClass().getMethod("getDateCreation").invoke(f);
            return v instanceof LocalDateTime d ? d : null;
        } catch (ReflectiveOperationException e) {
            return null;
        }
    }
}
