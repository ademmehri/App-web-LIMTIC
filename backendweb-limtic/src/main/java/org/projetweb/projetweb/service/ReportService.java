package org.projetweb.projetweb.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.enums.Corps;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.CampagneEtapeRepository;
import org.projetweb.projetweb.repository.CampagneRepository;
import org.projetweb.projetweb.repository.CampagneRubriqueRepository;
import org.projetweb.projetweb.repository.RapportFormRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.AuditService;
import org.projetweb.projetweb.service.GradeCorpsService;
import org.projetweb.projetweb.service.WorkflowService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Rapport d'activité : campagnes, avancement des rubriques F1–F18, contrôles, récapitulatif calculé.
 * Le récapitulatif ne compte que les lignes VALIDEES (ou VERROUILLEES).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ReportService {

    public static final List<String> SECTIONS = List.of(
            "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9",
            "F10", "F11", "F12", "F13", "F14", "F15", "F16", "F17", "F18");

    /** Rubriques portées par un enregistrement à workflow : code → catégorie de /api/forms. */
    public static final Map<String, String> CATEGORIES = new LinkedHashMap<>();
    static {
        CATEGORIES.put("F3", "chercheurs");
        CATEGORIES.put("F4", "doctorants");
        CATEGORIES.put("F5", "cadres");
        CATEGORIES.put("F6", "masteriens");
        CATEGORIES.put("F12", "habilitations");
        CATEGORIES.put("F13", "theses");
        CATEGORIES.put("F14", "masters-soutenus");
    }

    static final Map<String, Class<? extends FormulaireBase>> CLASSES = new LinkedHashMap<>();
    static {
        CLASSES.put("F3", Chercheur.class);
        CLASSES.put("F4", Doctorant.class);
        CLASSES.put("F5", CadreEquivalent.class);
        CLASSES.put("F6", Masterien.class);
        CLASSES.put("F12", Habilitation.class);
        CLASSES.put("F13", These.class);
        CLASSES.put("F14", MasterSoutenu.class);
    }

    @PersistenceContext
    private EntityManager em;

    private final CampagneRepository campagnes;
    private final CampagneRubriqueRepository rubriques;
    private final CampagneEtapeRepository etapes;
    private final WorkflowService workflow;
    private final GradeCorpsService gradeCorpsService;
    private final AuditService audit;
    private final RapportFormRepository formulaires;
    private final RapportFormService formService;
    private final ReportChecksService checks;
    private final RapportLigneService ligneService;

    // ═══ Campagnes ═════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public List<Map<String, Object>> lister() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Campagne c : campagnes.findAllByOrderByAnneeDesc()) out.add(resume(c));
        return out;
    }

    public Map<String, Object> creer(int annee, Compte acteur) {
        exigerGestion(acteur);
        if (annee < 2000 || annee > 2100) throw new IllegalArgumentException("Année invalide.");
        if (campagnes.findByAnnee(annee).isPresent()) {
            throw new IllegalArgumentException("Une campagne existe déjà pour " + annee + ".");
        }
        Campagne c = new Campagne();
        c.setAnnee(annee);
        c.setOuverture(LocalDate.of(annee, 11, 1));
        c.setFinSaisie(LocalDate.of(annee, 12, 15));
        c.setFinRevue(LocalDate.of(annee, 12, 28));
        c.setCloturePrevue(LocalDate.of(annee, 12, 31));
        c.setArreteBudget(LocalDate.of(annee, 10, 31));
        campagnes.save(c);
        for (String code : SECTIONS) rubriques.save(new CampagneRubrique(annee, code));
        journaliser(annee, Campagne.Statut.PREPARATION, acteur, "Création de la campagne", false);
        audit.enregistrer(acteur, "CREATION", "RAPPORT", null, "Campagne " + annee, null);
        return resume(c);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(int annee) {
        return detail(campagne(annee));
    }

    public Map<String, Object> changerStatut(int annee, String statut, String motif, boolean force, Compte acteur) {
        exigerGestion(acteur);
        Campagne c = campagne(annee);
        Campagne.Statut cible;
        try {
            cible = Campagne.Statut.valueOf(statut);
        } catch (Exception e) {
            throw new IllegalArgumentException("Étape inconnue : " + statut);
        }
        Campagne.Statut actuel = c.getStatut();
        if (cible == actuel) return detail(c);
        boolean avance = cible.ordinal() == actuel.ordinal() + 1;
        boolean recul = cible.ordinal() < actuel.ordinal();
        if (!avance && !recul) throw new IllegalArgumentException("Passage impossible : " + actuel + " → " + cible + ".");

        if (recul) {
            if (!AdminAccess.isSuperAdmin(acteur)) {
                throw new AccessDeniedException("Seul le super-administrateur peut revenir à une étape précédente.");
            }
            if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Le motif est obligatoire.");
            if (actuel == Campagne.Statut.CLOTUREE) {
                workflow.rouvrirAnnee(annee);
                formService.verrouiller(annee, false);
                ligneService.verrouiller(annee, false);
                c.setVerrouillee(false);
                c.setCloture(null);
            }
        } else {
            List<Map<String, Object>> checks = verifications(c);
            Map<String, Object> passage = checks.stream()
                    .filter(m -> actuel.name().equals(m.get("from"))).findFirst().orElseThrow();
            if (!Boolean.TRUE.equals(passage.get("pret"))) {
                if (!force) throw new IllegalArgumentException("Conditions de passage non remplies.");
                if (!AdminAccess.isSuperAdmin(acteur)) {
                    throw new AccessDeniedException("Seul le super-administrateur peut forcer un passage.");
                }
                if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Le motif est obligatoire pour forcer.");
                if (!Boolean.TRUE.equals(passage.get("forcable"))) {
                    throw new IllegalArgumentException("Une condition impérative (contrôle bloquant) ne peut pas être contournée.");
                }
            }
            if (cible == Campagne.Statut.CLOTUREE) {
                workflow.verrouillerAnnee(annee);
                formService.verrouiller(annee, true);
                ligneService.verrouiller(annee, true);
                c.setVerrouillee(true);
                c.setCloture(LocalDate.now());
            }
        }
        c.setStatut(cible);
        campagnes.save(c);
        journaliser(annee, cible, acteur, motif, force && avance);
        audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", null,
                "Campagne " + annee + " : " + actuel + " → " + cible, motif);
        return detail(c);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> conditionsDePassage(int annee) {
        return verifications(campagne(annee));
    }

    public Map<String, Object> parametres(int annee, SettingsReq req, Compte acteur) {
        exigerGestion(acteur);
        Campagne c = campagne(annee);
        if (c.isVerrouillee()) throw new IllegalArgumentException("Campagne clôturée : paramètres en lecture seule.");
        c.setOuverture(date(req.ouverture()));
        c.setFinSaisie(date(req.finSaisie()));
        c.setFinRevue(date(req.finRevue()));
        c.setCloturePrevue(date(req.cloturePrevue()));
        c.setArreteBudget(date(req.arreteBudget()));
        if (req.relances() != null) {
            c.setRelancesActives(Boolean.TRUE.equals(req.relances().actives()));
            if (req.relances().joursAvant() != null) {
                c.setRelancesJours(String.join(",", req.relances().joursAvant().stream().map(String::valueOf).toList()));
            }
        }
        campagnes.save(c);
        if (req.rubriques() != null) {
            for (RubReq r : req.rubriques()) {
                if (r.code() == null || !SECTIONS.contains(r.code())) continue;
                CampagneRubrique cr = ligneRubrique(annee, r.code());
                cr.setNeant(Boolean.TRUE.equals(r.neant()));
                cr.setResponsableNom(r.responsable() == null ? null : r.responsable().nom());
                cr.setResponsableSlug(r.responsable() == null ? null : r.responsable().slug());
                rubriques.save(cr);
            }
        }
        audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", null, "Paramètres de la campagne " + annee, null);
        return detail(c);
    }

    /** Reprise : réaffecte à la nouvelle année les effectifs encore en activité (à re-confirmer). */
    public Map<String, Object> reprise(int annee, boolean apercu, Compte acteur) {
        exigerGestion(acteur);
        Campagne c = campagne(annee);
        List<Map<String, Object>> elements = new ArrayList<>();
        int nCh = 0, nDo = 0, nCa = 0, nMa = 0;
        for (Chercheur x : charger(Chercheur.class)) {
            if (x.getStatut() != null && "ACTIF".equals(x.getStatut().name()) && aReprendre(x, annee)) {
                nCh++;
                if (!apercu) reprendre(x, annee);
            }
        }
        for (Doctorant x : charger(Doctorant.class)) {
            if (x.getStatut() != null && "EN_COURS".equals(x.getStatut().name()) && aReprendre(x, annee)) {
                nDo++;
                if (!apercu) reprendre(x, annee);
            }
        }
        for (CadreEquivalent x : charger(CadreEquivalent.class)) {
            if (x.getDateSortie() == null && aReprendre(x, annee)) {
                nCa++;
                if (!apercu) reprendre(x, annee);
            }
        }
        for (Masterien x : charger(Masterien.class)) {
            if (x.getStatut() != null && "EN_COURS".equals(x.getStatut().name()) && aReprendre(x, annee)) {
                nMa++;
                if (!apercu) reprendre(x, annee);
            }
        }
        elements.add(Map.of("label", "Enseignants-chercheurs actifs", "nombre", nCh));
        elements.add(Map.of("label", "Doctorants en cours", "nombre", nDo));
        elements.add(Map.of("label", "Cadres équivalents assistant", "nombre", nCa));
        elements.add(Map.of("label", "Étudiants en mastère en cours", "nombre", nMa));
        if (!apercu) {
            c.setReprisLe(LocalDateTime.now());
            campagnes.save(c);
            audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", null,
                    "Reprise des effectifs vers " + annee + " (" + (nCh + nDo + nCa + nMa) + " lignes)", null);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("source", annee - 1);
        out.put("elements", elements);
        out.put("dejaRepris", c.getReprisLe() == null ? null : c.getReprisLe().toLocalDate().toString());
        return out;
    }

    private boolean aReprendre(FormulaireBase f, int annee) {
        return f.getAnneeReference() == null || f.getAnneeReference() < annee;
    }

    private void reprendre(FormulaireBase f, int annee) {
        f.setAnneeReference(annee);
        f.setStatutValidation(StatutValidation.BROUILLON);
        f.setValidePar(null);
        f.setValideLe(null);
        f.setMotifRejet(null);
    }

    // ═══ Avancement ════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public Map<String, Object> avancement(int annee, Compte moi) {
        return Map.of("annee", annee, "sections", progression(annee, moi));
    }

    public Map<String, Object> marquerNeant(int annee, String code, boolean neant, String motif, Compte acteur) {
        exigerGestion(acteur);
        if (!SECTIONS.contains(code)) throw new IllegalArgumentException("Rubrique inconnue : " + code);
        if (campagne(annee).isVerrouillee()) throw new IllegalArgumentException("Campagne clôturée.");
        CampagneRubrique cr = ligneRubrique(annee, code);
        cr.setNeant(neant);
        rubriques.save(cr);
        audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", null,
                "Rubrique " + code + (neant ? " marquée « Néant »" : " : « Néant » retiré") + " (" + annee + ")", motif);
        return avancement(annee, acteur);
    }

    private List<Map<String, Object>> progression(int annee, Compte moi) {
        Map<String, CampagneRubrique> par = new HashMap<>();
        for (CampagneRubrique r : rubriques.findByAnnee(annee)) par.put(r.getCode(), r);
        List<Map<String, Object>> out = new ArrayList<>();
        for (String code : SECTIONS) {
            int[] n = compteurs(code, annee, moi); // total, validees, soumises, brouillons, rejetees, miennes
            CampagneRubrique r = par.get(code);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", code);
            m.put("total", n[0]);
            m.put("validees", n[1]);
            m.put("soumises", n[2]);
            m.put("brouillons", n[3]);
            m.put("rejetees", n[4]);
            m.put("neant", r != null && r.isNeant());
            Map<String, Object> resp = null;
            if (r != null && r.getResponsableNom() != null && !r.getResponsableNom().isBlank()) {
                resp = new LinkedHashMap<>();
                resp.put("nom", r.getResponsableNom());
                resp.put("slug", r.getResponsableSlug());
            }
            m.put("responsable", resp);
            m.put("mesLignes", n[5]);
            m.put("miseAJour", null);
            out.add(m);
        }
        return out;
    }

    /** [total, validées, soumises, brouillons, rejetées, miennes]. */
    private int[] compteurs(String code, int annee, Compte moi) {
        int[] n = new int[6];
        Class<? extends FormulaireBase> cls = CLASSES.get(code);
        if (cls != null) {
            String email = moi == null ? null : moi.getEmail();
            for (FormulaireBase f : charger(cls)) {
                if (f.getAnneeReference() != null && f.getAnneeReference() != annee) continue;
                n[0]++;
                StatutValidation s = f.getStatutValidation() == null ? StatutValidation.BROUILLON : f.getStatutValidation();
                switch (s) {
                    case VALIDE, VERROUILLE -> n[1]++;
                    case SOUMIS -> n[2]++;
                    default -> {
                        if (f.getMotifRejet() != null && !f.getMotifRejet().isBlank()) n[4]++; else n[3]++;
                    }
                }
                if (email != null && email.equalsIgnoreCase(f.getCreePar())) n[5]++;
            }
            return n;
        }
        switch (code) {
            case "F1" -> { n[0] = 1; n[1] = 1; }  // identité : fiche du site, toujours disponible
            case "F2", "F18" -> {
                RapportForm f = formulaires.findByAnneeAndCode(annee, code).orElse(null);
                if (f != null) {
                    n[0] = 1;
                    switch (f.getEtat()) {
                        case VALIDE, VERROUILLE -> n[1] = 1;
                        case SOUMIS -> n[2] = 1;
                        default -> { if (f.getMotif() != null && !f.getMotif().isBlank()) n[4] = 1; else n[3] = 1; }
                    }
                    if (moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(f.getMisAJourPar())) n[5] = 1;
                }
            }
            case "F7" -> {
                for (Publication p : charger(Publication.class)) {
                    if (p.getAnneePublication() != annee) continue;
                    n[0]++;
                    switch (p.getStatut()) {
                        case PUBLIEE -> n[1]++;
                        case EN_ATTENTE -> n[2]++;
                        default -> n[4]++;
                    }
                }
            }
            case "F15" -> {
                for (Event e : charger(Event.class)) {
                    if (e.getType() != Event.EventType.SOUTENANCE && e.getStartDate() != null
                            && e.getStartDate().getYear() == annee) { n[0]++; n[1]++; }
                }
            }
            case "F16" -> {
                for (Convention c : charger(Convention.class)) {
                    if (enVigueur(c.getDateDebut(), c.getDateFin(), annee)) { n[0]++; n[1]++; }
                }
            }
            case "F17" -> {
                for (Project p : charger(Project.class)) {
                    if (enVigueur(p.getStartDate(), p.getEndDate(), annee)) { n[0]++; n[1]++; }
                }
            }
            case "F8", "F10", "F11" -> { return ligneService.compteurs(annee, code, moi); }
            default -> { /* F9 : repris des publications de type chapitre, pas encore typées */ }
        }
        return n;
    }

    // ═══ Contrôles ═════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public Map<String, Object> controles(int annee) {
        return checks.compter(annee);
    }

    private static boolean cinValide(String cin) {
        return cin != null && cin.trim().matches("\\d{8}");
    }

    // ═══ Récapitulatif ═════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public Map<String, Object> recapitulatif(int annee, boolean detail) {
        Map<String, Integer> valeurs = calculer(annee);
        Map<String, Integer> precedent = campagnes.findByAnnee(annee - 1).isPresent() ? calculer(annee - 1) : null;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("annee", annee);
        out.put("valeurs", valeurs);
        out.put("precedent", precedent);
        out.put("source", "serveur");
        if (detail) {
            String[][] lignes = {
                    {"I-1", "corpsA"}, {"I-2", "corpsB"}, {"I-3", "doctorants"}, {"I-4", "masteriens"}, {"I-5", "cadres"},
                    {"II-1", "publications"}, {"II-2", "ouvrages"}, {"II-3", "chapitres"}, {"II-4", "brevets"},
                    {"II-5", "obtentions"}, {"II-6", "habilitations"}, {"II-7", "theses"}, {"II-8", "masteres"},
                    {"III-1", "seminaires"}, {"III-2", "conventions"}, {"III-3", "projets"}};
            List<Map<String, Object>> l = new ArrayList<>();
            for (String[] def : lignes) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("code", def[0]);
                m.put("valeur", valeurs.get(def[1]));
                m.put("precedent", precedent == null ? null : precedent.get(def[1]));
                m.put("elements", List.of());
                l.add(m);
            }
            out.put("lignes", l);
            out.put("axes", null);
            out.put("calculeLe", LocalDateTime.now().toString());
        }
        return out;
    }

    private Map<String, Integer> calculer(int annee) {
        LocalDate debut = LocalDate.of(annee, 1, 1);
        LocalDate fin = LocalDate.of(annee, 12, 31);
        Map<String, Integer> v = new LinkedHashMap<>();
        int a = 0, b = 0;
        for (Chercheur c : charger(Chercheur.class)) {
            if (!valide(c) || c.getStatut() == null || !"ACTIF".equals(c.getStatut().name())) continue;
            Corps corps = gradeCorpsService.corpsDe(c.getGrade());
            if (corps == Corps.A) a++;
            else if (corps == Corps.B) b++;
        }
        v.put("corpsA", a);
        v.put("corpsB", b);
        int doc = 0, theses = 0;
        for (Doctorant d : charger(Doctorant.class)) {
            if (!valide(d)) continue;
            if (d.getDateSoutenance() != null && d.getDateSoutenance().getYear() == annee) theses++;
            LocalDate ins = d.getDateInscription();
            boolean inscrit = ins != null ? !ins.isAfter(fin)
                    : d.getAnneePremiereInscription() != null && d.getAnneePremiereInscription() <= annee;
            if (inscrit && (d.getDateSoutenance() == null || !d.getDateSoutenance().isBefore(debut))) doc++;
        }
        v.put("doctorants", doc);
        int cad = 0;
        for (CadreEquivalent c : charger(CadreEquivalent.class)) {
            if (valide(c) && (c.getDateEntree() == null || !c.getDateEntree().isAfter(fin))
                    && (c.getDateSortie() == null || !c.getDateSortie().isBefore(debut))) cad++;
        }
        v.put("cadres", cad);
        int mas = 0, masteres = 0;
        for (Masterien m : charger(Masterien.class)) {
            if (!valide(m)) continue;
            if (m.getDateSoutenance() != null && m.getDateSoutenance().getYear() == annee) masteres++;
            boolean inscrit = m.getAnneePremiereInscription() != null && m.getAnneePremiereInscription() <= annee;
            if (inscrit && (m.getDateSoutenance() == null || !m.getDateSoutenance().isBefore(debut))) mas++;
        }
        v.put("masteriens", mas);
        // Nature des publications (revue / chapitre / indexée) non portée par le modèle : valeur inconnue.
        v.put("publications", null);
        v.put("ouvrages", ligneService.compterValidees(annee, "F8"));
        v.put("chapitres", null);
        v.put("brevets", ligneService.compterValidees(annee, "F10"));
        v.put("obtentions", ligneService.compterValidees(annee, "F11"));
        int hab = 0;
        for (Habilitation h : charger(Habilitation.class)) {
            if (valide(h) && h.getAnneeSoutenance() != null && h.getAnneeSoutenance() == annee) hab++;
        }
        v.put("habilitations", hab);
        int th = 0;
        for (These t : charger(These.class)) {
            if (valide(t) && t.getAnneeSoutenance() != null && t.getAnneeSoutenance() == annee) th++;
        }
        v.put("theses", Math.max(th, theses));
        int ms = 0;
        for (MasterSoutenu m : charger(MasterSoutenu.class)) {
            if (valide(m) && m.getAnneeSoutenance() != null && m.getAnneeSoutenance() == annee) ms++;
        }
        v.put("masteres", Math.max(ms, masteres));
        int sem = 0;
        for (Event e : charger(Event.class)) {
            if (e.getType() != Event.EventType.SOUTENANCE && e.getStartDate() != null
                    && e.getStartDate().getYear() == annee) sem++;
        }
        v.put("seminaires", sem);
        int conv = 0;
        for (Convention c : charger(Convention.class)) if (enVigueur(c.getDateDebut(), c.getDateFin(), annee)) conv++;
        v.put("conventions", conv);
        int proj = 0;
        for (Project p : charger(Project.class)) if (enVigueur(p.getStartDate(), p.getEndDate(), annee)) proj++;
        v.put("projets", proj);
        return v;
    }

    private static boolean valide(FormulaireBase f) {
        return f.getStatutValidation() == StatutValidation.VALIDE || f.getStatutValidation() == StatutValidation.VERROUILLE;
    }

    private static boolean enVigueur(LocalDate debut, LocalDate fin, int annee) {
        if (debut != null && debut.isAfter(LocalDate.of(annee, 12, 31))) return false;
        return fin == null || !fin.isBefore(LocalDate.of(annee, 1, 1));
    }

    // ═══ Points d'attention, tâches, activité ═════════════════════════════

    @Transactional(readOnly = true)
    public List<Map<String, Object>> alertes(int annee) {
        List<Map<String, Object>> out = new ArrayList<>();
        int sansEtab = 0, cinKo = 0, doc = 0, mas = 0, cad = 0;
        for (Doctorant d : charger(Doctorant.class)) {
            if (d.getEtablissement() == null) sansEtab++;
            if (!cinValide(d.getCin())) doc++;
        }
        for (Masterien m : charger(Masterien.class)) if (!cinValide(m.getCin())) mas++;
        for (CadreEquivalent c : charger(CadreEquivalent.class)) if (!cinValide(c.getCin())) cad++;
        cinKo = doc + mas + cad;
        ajouter(out, "doctorants-etablissement", "Doctorants sans établissement",
                "Établissement d’inscription manquant (F4)", sansEtab);
        List<String> parts = new ArrayList<>();
        if (doc > 0) parts.add(doc + (doc > 1 ? " doctorants" : " doctorant"));
        if (mas > 0) parts.add(mas + (mas > 1 ? " mastériens" : " mastérien"));
        if (cad > 0) parts.add(cad + (cad > 1 ? " cadres" : " cadre"));
        ajouter(out, "cin", "CIN manquants ou invalides", String.join(", ", parts), cinKo);

        List<String> orphelines = new ArrayList<>();
        Map<String, CampagneRubrique> par = new HashMap<>();
        for (CampagneRubrique r : rubriques.findByAnnee(annee)) par.put(r.getCode(), r);
        for (String code : SECTIONS) {
            CampagneRubrique r = par.get(code);
            if (r == null || (!r.isNeant() && (r.getResponsableNom() == null || r.getResponsableNom().isBlank()))) {
                orphelines.add(code);
            }
        }
        ajouter(out, "rubriques-responsable", "Rubriques sans responsable",
                String.join(", ", orphelines.size() > 4 ? orphelines.subList(0, 4) : orphelines)
                        + (orphelines.size() > 4 ? "…" : ""), orphelines.size());

        int anciens = 0;
        LocalDateTime seuil = LocalDateTime.now().minus(7, ChronoUnit.DAYS);
        for (Map<String, Object> r : lignes(annee, null)) {
            if ("SOUMIS".equals(r.get("etat")) && r.get("soumisLe") != null
                    && LocalDateTime.parse((String) r.get("soumisLe")).isBefore(seuil)) anciens++;
        }
        ajouter(out, "soumis-7j", "Lignes soumises depuis plus de 7 jours", "En attente de validation ou de rejet", anciens);
        return out;
    }

    private void ajouter(List<Map<String, Object>> out, String key, String label, String detail, int n) {
        if (n <= 0) return;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("detail", detail);
        m.put("nombre", n);
        out.add(m);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> mesTaches(int annee, Compte moi) {
        Campagne c = campagne(annee);
        List<Map<String, Object>> out = new ArrayList<>();
        if (c.getStatut() == Campagne.Statut.CLOTUREE || c.getStatut() == Campagne.Statut.PREPARATION) return out;
        String echeance = iso(c.getStatut() == Campagne.Statut.REVUE ? c.getFinRevue() : c.getFinSaisie());
        List<Map<String, Object>> toutes = lignes(annee, moi);
        if (AdminAccess.canValidateReport(moi)) {
            Map<String, Integer> parSection = new LinkedHashMap<>();
            for (Map<String, Object> r : toutes) {
                if ("SOUMIS".equals(r.get("etat"))) parSection.merge((String) r.get("section"), 1, Integer::sum);
            }
            parSection.forEach((code, n) -> out.add(tache("valider-" + code,
                    "Valider " + n + (n > 1 ? " lignes" : " ligne") + " (" + code + ")",
                    "En attente de votre validation", "A_FAIRE", echeance, code)));
        }
        long brouillons = toutes.stream().filter(r -> Boolean.TRUE.equals(r.get("mienne")) && "BROUILLON".equals(r.get("etat"))).count();
        long rejetees = toutes.stream().filter(r -> Boolean.TRUE.equals(r.get("mienne")) && "REJETE".equals(r.get("etat"))).count();
        if (brouillons > 0 && c.getStatut() == Campagne.Statut.SAISIE) {
            out.add(tache("soumettre", "Soumettre " + brouillons + (brouillons > 1 ? " brouillons" : " brouillon"),
                    "Vos lignes ne sont pas encore transmises pour validation", "EN_COURS", iso(c.getFinSaisie()), null));
        }
        if (rejetees > 0) {
            out.add(tache("corriger", "Corriger " + rejetees + (rejetees > 1 ? " lignes rejetées" : " ligne rejetée"),
                    "Motif indiqué sur chaque ligne", "A_FAIRE", echeance, null));
        }
        return out;
    }

    /** Tâches de suivi (écran « Tâches ») : à valider, brouillons à soumettre, lignes rejetées. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> taches(int annee, boolean mine, Compte moi) {
        boolean valideur = AdminAccess.canValidateReport(moi);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : lignes(annee, moi)) {
            boolean mienne = Boolean.TRUE.equals(r.get("mienne"));
            if ((mine || !valideur) && !mienne) continue;
            String etat = String.valueOf(r.get("etat"));
            String tab;
            switch (etat) {
                case "SOUMIS" -> tab = valideur ? "a-valider" : null;
                case "BROUILLON" -> tab = "mes-rubriques";
                case "REJETE" -> tab = "rejets";
                default -> tab = null;
            }
            if (tab == null) continue;
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("id", String.valueOf(r.get("id")));
            t.put("tab", tab);
            t.put("section", r.get("section"));
            t.put("element", r.get("intitule"));
            t.put("etat", etat);
            Object date = "SOUMIS".equals(etat) && r.get("soumisLe") != null ? r.get("soumisLe") : r.get("creeLe");
            t.put("date", date == null ? "" : date);
            t.put("motif", r.get("motif"));
            t.put("proprietaire", r.get("auteur"));
            out.add(t);
        }
        return out;
    }

    private Map<String, Object> tache(String id, String titre, String detail, String etat, String echeance, String section) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("titre", titre);
        m.put("detail", detail);
        m.put("etat", etat);
        m.put("echeance", echeance);
        m.put("section", section);
        return m;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> activite(int annee) {
        Campagne c = campagne(annee);
        LocalDate debut = c.getOuverture() != null ? c.getOuverture() : LocalDate.of(annee, 11, 1);
        LocalDate lundi = debut.minusDays(debut.getDayOfWeek().getValue() - 1L);
        LocalDate aujourdhui = LocalDate.now();
        int semaines = (int) Math.max(1, Math.min(52, ChronoUnit.WEEKS.between(lundi, aujourdhui) + 1));
        int[] saisies = new int[semaines];
        int[] validations = new int[semaines];
        for (Class<? extends FormulaireBase> cls : CLASSES.values()) {
            for (FormulaireBase f : charger(cls)) {
                LocalDateTime cree = creeLe(f);
                if (cree != null) {
                    int i = (int) ChronoUnit.WEEKS.between(lundi, cree.toLocalDate());
                    if (i >= 0 && i < semaines) saisies[i]++;
                }
                if (f.getValideLe() != null) {
                    int i = (int) ChronoUnit.WEEKS.between(lundi, f.getValideLe().toLocalDate());
                    if (i >= 0 && i < semaines) validations[i]++;
                }
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < semaines; i++) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("semaine", i + 1);
            m.put("debut", lundi.plusWeeks(i).toString());
            m.put("saisies", saisies[i]);
            m.put("validations", validations[i]);
            out.add(m);
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> evenements(int annee) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (CampagneEtape e : etapes.findByAnneeOrderByDateAsc(annee)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", "campagne-" + e.getId());
            m.put("type", "CAMPAGNE");
            m.put("libelle", "Campagne : " + e.getEtape());
            m.put("auteur", e.getAuteur() == null ? "" : e.getAuteur());
            m.put("date", e.getDate().toString());
            out.add(m);
        }
        for (Class<? extends FormulaireBase> cls : CLASSES.values()) {
            for (FormulaireBase f : charger(cls)) {
                if (f.getValideLe() != null && (f.getAnneeReference() == null || f.getAnneeReference() == annee)) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", "val-" + cls.getSimpleName() + "-" + f.getId());
                    m.put("type", "VALIDATION");
                    m.put("libelle", "Validation : " + intitule(f));
                    m.put("auteur", f.getValidePar() == null ? "" : f.getValidePar());
                    m.put("date", f.getValideLe().toString());
                    out.add(m);
                }
            }
        }
        out.sort((x, y) -> ((String) y.get("date")).compareTo((String) x.get("date")));
        return out.size() > 30 ? new ArrayList<>(out.subList(0, 30)) : out;
    }

    // ═══ Lignes (enregistrements à workflow) ═══════════════════════════════

    /** Toutes les lignes des rubriques à workflow ; `moi` sert au drapeau « mienne ». */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> lignes(int annee, Compte moi) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<String, Class<? extends FormulaireBase>> e : CLASSES.entrySet()) {
            for (FormulaireBase f : charger(e.getValue())) {
                if (f.getAnneeReference() != null && f.getAnneeReference() != annee) continue;
                out.add(ligne(e.getKey(), f, moi));
            }
        }
        for (String code : List.of("F2", "F18")) {
            formulaires.findByAnneeAndCode(annee, code).ifPresent(f -> out.add(ligneFormulaire(code, f, moi)));
        }
        out.addAll(ligneService.enregistrements(annee, moi));
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> page(int annee, boolean mine, int page, int size, Compte moi) {
        List<Map<String, Object>> toutes = lignes(annee, moi);
        if (mine) toutes.removeIf(r -> !Boolean.TRUE.equals(r.get("mienne")));
        else if (!AdminAccess.canValidateReport(moi)) toutes.removeIf(r -> !Boolean.TRUE.equals(r.get("mienne")));
        int from = Math.min(toutes.size(), Math.max(0, page) * size);
        int to = Math.min(toutes.size(), from + size);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", new ArrayList<>(toutes.subList(from, to)));
        out.put("total", toutes.size());
        out.put("page", page);
        out.put("size", size);
        return out;
    }

    /** Changement d'état d'une ligne (« categorie:id »). */
    public Map<String, Object> changerEtat(int annee, String id, String etat, String motif, Compte acteur) {
        Campagne c = campagne(annee);
        if (c.isVerrouillee()) throw new IllegalArgumentException("Campagne clôturée : lecture seule.");
        if (c.getStatut() == Campagne.Statut.PREPARATION) {
            throw new IllegalArgumentException("La saisie n'est pas encore ouverte.");
        }
        if (id.equals("F2") || id.equals("F18")) return changerEtatFormulaire(annee, id, etat, motif, acteur);
        if (id.startsWith(RapportLigneService.CATEGORIE + ":")) {
            try {
                return ligneService.changerEtat(Long.valueOf(id.substring(RapportLigneService.CATEGORIE.length() + 1)), etat, motif, acteur);
            } catch (NumberFormatException ex) {
                throw new IllegalArgumentException("Identifiant de ligne invalide.");
            }
        }
        int sep = id.indexOf(':');
        if (sep < 0) throw new IllegalArgumentException("Identifiant de ligne invalide.");
        String categorie = id.substring(0, sep);
        Long ligneId;
        try {
            ligneId = Long.valueOf(id.substring(sep + 1));
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Identifiant de ligne invalide.");
        }
        switch (etat) {
            case "SOUMIS" -> workflow.soumettre(categorie, ligneId, acteur);
            case "VALIDE" -> {
                if (!AdminAccess.canValidateReport(acteur)) throw new AccessDeniedException("Droit de validation requis.");
                workflow.valider(categorie, ligneId, acteur);
            }
            case "BROUILLON", "REJETE" -> {
                if (!AdminAccess.canValidateReport(acteur)) throw new AccessDeniedException("Droit de validation requis.");
                workflow.rejeter(categorie, ligneId, motif);
            }
            default -> throw new IllegalArgumentException("État inconnu : " + etat);
        }
        String action = "VALIDE".equals(etat) ? "VALIDATION" : "SOUMIS".equals(etat) ? "MODIFICATION" : "REJET";
        audit.enregistrer(acteur, action, "RAPPORT", ligneId, "Ligne " + id + " → " + etat, motif);
        String code = CATEGORIES.entrySet().stream().filter(x -> x.getValue().equals(categorie))
                .map(Map.Entry::getKey).findFirst().orElse(null);
        return lignes(annee, acteur).stream().filter(r -> id.equals(r.get("id"))).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Ligne introuvable (" + code + ")."));
    }

    private Map<String, Object> changerEtatFormulaire(int annee, String code, String etat, String motif, Compte acteur) {
        RapportForm f = formulaires.findByAnneeAndCode(annee, code)
                .orElseThrow(() -> new IllegalArgumentException("Formulaire " + code + " non saisi."));
        switch (etat) {
            case "VALIDE" -> {
                if (!AdminAccess.isAdminOrDirecteur(acteur)) throw new AccessDeniedException("Validation réservée au directeur.");
                if (f.getEtat() != StatutValidation.SOUMIS) throw new IllegalArgumentException("Seul un formulaire soumis peut être validé.");
                f.setEtat(StatutValidation.VALIDE);
                f.setValidePar(acteur.getEmail());
                f.setValideLe(LocalDateTime.now());
                f.setMotif(null);
            }
            case "BROUILLON", "REJETE" -> {
                if (!AdminAccess.isAdminOrDirecteur(acteur)) throw new AccessDeniedException("Rejet réservé au directeur.");
                if (f.getEtat() != StatutValidation.SOUMIS) throw new IllegalArgumentException("Seul un formulaire soumis peut être rejeté.");
                if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
                f.setEtat(StatutValidation.BROUILLON);
                f.setMotif(motif.trim());
            }
            default -> throw new IllegalArgumentException("État non modifiable ici : " + etat);
        }
        formulaires.save(f);
        audit.enregistrer(acteur, "VALIDE".equals(etat) ? "VALIDATION" : "REJET", "RAPPORT", f.getId(),
                "Formulaire " + code + " (" + annee + ") → " + etat, motif);
        return ligneFormulaire(code, f, acteur);
    }

    private Map<String, Object> ligneFormulaire(String code, RapportForm f, Compte moi) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", code);
        m.put("section", code);
        m.put("intitule", "F2".equals(code) ? "Résumé du rapport" : "Budget");
        m.put("personne", null);
        m.put("axe", null);
        m.put("auteur", f.getMisAJourPar() == null ? "" : f.getMisAJourPar());
        m.put("etat", RapportFormService.etat(f));
        m.put("creeLe", f.getMisAJourLe() == null ? "" : f.getMisAJourLe().toString());
        m.put("soumisLe", f.getEtat() == StatutValidation.SOUMIS && f.getMisAJourLe() != null ? f.getMisAJourLe().toString() : null);
        m.put("valideLe", f.getValideLe() == null ? null : f.getValideLe().toString());
        m.put("motif", f.getMotif());
        m.put("mienne", moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(f.getMisAJourPar()));
        m.put("validePar", f.getValidePar());
        m.put("pieceJointe", null);
        return m;
    }

    public Map<String, Object> validerEnLot(int annee, List<String> ids, Compte acteur) {
        if (!AdminAccess.canValidateReport(acteur)) throw new AccessDeniedException("Droit de validation requis.");
        int n = 0;
        for (String id : ids) {
            try {
                changerEtat(annee, id, "VALIDE", null, acteur);
                n++;
            } catch (IllegalArgumentException ignore) {
                // ligne non soumise : ignorée
            }
        }
        return Map.of("valides", n);
    }

    public Map<String, Object> traiterEnLot(int annee, List<String> ids, String etat, String motif, Compte acteur) {
        int n = 0;
        for (String id : ids) {
            try {
                changerEtat(annee, id, etat, motif, acteur);
                n++;
            } catch (IllegalArgumentException ignore) {
                // ligne dans un autre état : ignorée
            }
        }
        return Map.of("traites", n);
    }

    Map<String, Object> ligne(String code, FormulaireBase f, Compte moi) {
        StatutValidation s = f.getStatutValidation() == null ? StatutValidation.BROUILLON : f.getStatutValidation();
        boolean rejetee = s == StatutValidation.BROUILLON && f.getMotifRejet() != null && !f.getMotifRejet().isBlank();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", CATEGORIES.get(code) + ":" + f.getId());
        m.put("section", code);
        m.put("intitule", intitule(f));
        Map<String, Object> pers = null;
        if (f instanceof PersonneRapport p) {
            pers = new LinkedHashMap<>();
            pers.put("nom", (p.getPrenom() == null ? "" : p.getPrenom() + " ") + p.getNom());
            pers.put("photoUrl", p.getPhotoUrl());
        }
        m.put("personne", pers);
        m.put("axe", null);
        m.put("auteur", f.getCreePar() == null ? "" : f.getCreePar());
        m.put("etat", rejetee ? "REJETE" : s.name());
        LocalDateTime cree = creeLe(f);
        m.put("creeLe", cree == null ? "" : cree.toString());
        LocalDateTime modif = modifieLe(f);
        m.put("soumisLe", s == StatutValidation.SOUMIS && modif != null ? modif.toString() : null);
        m.put("valideLe", f.getValideLe() == null ? null : f.getValideLe().toString());
        m.put("motif", rejetee ? f.getMotifRejet() : null);
        m.put("mienne", moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(f.getCreePar()));
        m.put("validePar", f.getValidePar());
        m.put("pieceJointe", null);
        return m;
    }

    private static LocalDateTime creeLe(FormulaireBase f) {
        if (f instanceof PersonneRapport p) return p.getDateCreation();
        if (f instanceof Chercheur c) return c.getDateCreation();
        if (f instanceof These t) return t.getDateCreation();
        if (f instanceof MasterSoutenu m) return m.getDateCreation();
        if (f instanceof Habilitation h) return h.getDateCreation();
        return null;
    }

    private static LocalDateTime modifieLe(FormulaireBase f) {
        if (f instanceof PersonneRapport p) return p.getDateDerniereModification();
        if (f instanceof Chercheur c) return c.getDateDerniereModification();
        if (f instanceof These t) return t.getDateDerniereModification();
        if (f instanceof MasterSoutenu m) return m.getDateDerniereModification();
        if (f instanceof Habilitation h) return h.getDateDerniereModification();
        return null;
    }

    private static String intitule(FormulaireBase f) {
        if (f instanceof Doctorant d) return "Doctorant : " + nomComplet(d);
        if (f instanceof Masterien m) return "Mastérien : " + nomComplet(m);
        if (f instanceof CadreEquivalent c) return "Cadre : " + nomComplet(c);
        if (f instanceof Chercheur c) {
            Compte k = c.getCompte();
            return "Enseignant-chercheur : " + (k == null ? "#" + c.getId() : (k.getPrenom() + " " + k.getNom()).trim());
        }
        if (f instanceof These t) return "Thèse : " + (t.getTitre() == null ? "#" + t.getId() : t.getTitre());
        if (f instanceof MasterSoutenu m) return "Mastère soutenu : " + (m.getSujet() == null ? "#" + m.getId() : m.getSujet());
        if (f instanceof Habilitation h) return "Habilitation : " + (h.getTitre() == null ? "#" + h.getId() : h.getTitre());
        return "#" + f.getId();
    }

    private static String nomComplet(PersonneRapport p) {
        return ((p.getPrenom() == null ? "" : p.getPrenom() + " ") + (p.getNom() == null ? "" : p.getNom())).trim();
    }

    // ═══ Détail de campagne et conditions de passage ═══════════════════════

    private Map<String, Object> resume(Campagne c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("annee", c.getAnnee());
        m.put("statut", c.getStatut().name());
        m.put("ouverture", iso(c.getOuverture()));
        m.put("finSaisie", iso(c.getFinSaisie()));
        m.put("arreteBudget", iso(c.getArreteBudget()));
        m.put("finRevue", iso(c.getFinRevue()));
        m.put("cloturePrevue", iso(c.getCloturePrevue()));
        m.put("cloture", iso(c.getCloture()));
        m.put("verrouillee", c.isVerrouillee());
        return m;
    }

    private Map<String, Object> detail(Campagne c) {
        Map<String, Object> m = resume(c);
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("ouverture", iso(c.getOuverture()));
        p.put("finSaisie", iso(c.getFinSaisie()));
        p.put("finRevue", iso(c.getFinRevue()));
        p.put("cloturePrevue", iso(c.getCloturePrevue()));
        p.put("arreteBudget", iso(c.getArreteBudget()));
        Map<String, CampagneRubrique> par = new HashMap<>();
        for (CampagneRubrique r : rubriques.findByAnnee(c.getAnnee())) par.put(r.getCode(), r);
        List<Map<String, Object>> rub = new ArrayList<>();
        for (String code : SECTIONS) {
            CampagneRubrique r = par.get(code);
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("code", code);
            Map<String, Object> resp = null;
            if (r != null && r.getResponsableNom() != null && !r.getResponsableNom().isBlank()) {
                resp = new LinkedHashMap<>();
                resp.put("nom", r.getResponsableNom());
                resp.put("slug", r.getResponsableSlug());
            }
            x.put("responsable", resp);
            x.put("neant", r != null && r.isNeant());
            rub.add(x);
        }
        p.put("rubriques", rub);
        List<Integer> jours = new ArrayList<>();
        if (c.getRelancesJours() != null && !c.getRelancesJours().isBlank()) {
            for (String s : c.getRelancesJours().split(",")) {
                try { jours.add(Integer.parseInt(s.trim())); } catch (NumberFormatException ignore) { /* ignoré */ }
            }
        }
        p.put("relances", Map.of("actives", c.isRelancesActives(), "joursAvant", jours));
        m.put("parametres", p);
        List<Map<String, Object>> hist = new ArrayList<>();
        for (CampagneEtape e : etapes.findByAnneeOrderByDateAsc(c.getAnnee())) {
            Map<String, Object> h = new LinkedHashMap<>();
            h.put("etape", e.getEtape().name());
            h.put("date", e.getDate().toString());
            h.put("auteur", e.getAuteur() == null ? "" : e.getAuteur());
            h.put("motif", e.getMotif());
            h.put("force", e.isForcee());
            h.put("compteRendu", null);
            hist.add(h);
        }
        m.put("historique", hist);
        m.put("reunions", List.of());
        m.put("relancesDisponibles", false);
        m.put("versionFinale", null);
        return m;
    }

    private List<Map<String, Object>> verifications(Campagne c) {
        int annee = c.getAnnee();
        List<Map<String, Object>> sections = progression(annee, null);
        Map<String, Map<String, Object>> par = new HashMap<>();
        for (Map<String, Object> s : sections) par.put((String) s.get("code"), s);
        Map<String, Object> ctrl = controles(annee);
        int bloquants = (Integer) ctrl.get("bloquants");

        List<String> sansDate = new ArrayList<>();
        if (c.getOuverture() == null) sansDate.add("ouverture");
        if (c.getFinSaisie() == null) sansDate.add("fin de la saisie");
        if (c.getFinRevue() == null) sansDate.add("fin de la revue");
        if (c.getCloturePrevue() == null) sansDate.add("clôture prévue");
        List<String> sansResp = new ArrayList<>();
        for (Map<String, Object> s : sections) {
            if (!Boolean.TRUE.equals(s.get("neant")) && s.get("responsable") == null) sansResp.add((String) s.get("code"));
        }
        List<String> incompletes = new ArrayList<>();
        int soumises = 0;
        for (Map<String, Object> s : sections) {
            soumises += (Integer) s.get("soumises");
            if (Boolean.TRUE.equals(s.get("neant"))) continue;
            int total = (Integer) s.get("total");
            if (total == 0 || (Integer) s.get("brouillons") + (Integer) s.get("rejetees") > 0) {
                incompletes.add((String) s.get("code"));
            }
        }
        Map<String, Object> f1 = par.get("F1"), f2 = par.get("F2"), f18 = par.get("F18");

        List<Map<String, Object>> prep = new ArrayList<>();
        prep.add(cond("dates", "Dates de la campagne fixées", sansDate.isEmpty(),
                sansDate.isEmpty() ? null : "À renseigner : " + String.join(", ", sansDate), false));
        prep.add(cond("responsables", "Un responsable (ou « Néant ») pour chaque rubrique", sansResp.isEmpty(),
                sansResp.isEmpty() ? null : sansResp.size() + " rubrique(s) sans responsable : " + abrege(sansResp), false));
        prep.add(cond("f1", "Identité de la structure (F1) complétée",
                (Integer) f1.get("total") > 0 && (Integer) f1.get("brouillons") + (Integer) f1.get("rejetees") == 0, null, false));

        boolean echeance = c.getFinSaisie() != null && !LocalDate.now().isBefore(c.getFinSaisie());
        List<Map<String, Object>> entree = new ArrayList<>();
        entree.add(cond("echeance", "Échéance de saisie atteinte", echeance,
                c.getFinSaisie() == null ? "Échéance non fixée" : "Fin de la saisie : " + c.getFinSaisie(), false));
        entree.add(cond("rubriques", "Toutes les rubriques soumises ou marquées « Néant »", incompletes.isEmpty(),
                incompletes.isEmpty() ? null : incompletes.size() + " rubrique(s) incomplète(s) : " + abrege(incompletes), false));

        List<Map<String, Object>> revue = new ArrayList<>();
        revue.add(cond("controles", "Aucun contrôle bloquant", bloquants == 0,
                bloquants == 0 ? null : bloquants + " contrôle(s) bloquant(s) à corriger", true));
        revue.add(cond("soumis", "Aucune ligne « Soumis » en attente", soumises == 0,
                soumises == 0 ? null : soumises + " ligne(s) à valider ou rejeter", false));
        revue.add(cond("f2", "Résumé (F2) validé par le directeur", termine(f2), "Toutes les parties du résumé doivent être validées", false));
        revue.add(cond("f18", "Budget (F18) validé par le directeur", termine(f18), "Budget non validé", false));

        List<Map<String, Object>> out = new ArrayList<>();
        out.add(passage("PREPARATION", "SAISIE", "toutes", prep));
        out.add(passage("SAISIE", "REVUE", "une", entree));
        out.add(passage("REVUE", "CLOTUREE", "toutes", revue));
        return out;
    }

    private static boolean termine(Map<String, Object> s) {
        int total = (Integer) s.get("total");
        return Boolean.TRUE.equals(s.get("neant")) || (total > 0 && (Integer) s.get("validees") == total);
    }

    private static String abrege(List<String> l) {
        return l.size() > 4 ? String.join(", ", l.subList(0, 4)) + "…" : String.join(", ", l);
    }

    private Map<String, Object> cond(String key, String label, boolean ok, String detail, boolean imperative) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("ok", ok);
        m.put("detail", ok ? null : detail);
        m.put("imperative", imperative);
        return m;
    }

    private Map<String, Object> passage(String from, String to, String mode, List<Map<String, Object>> conds) {
        boolean pret = "une".equals(mode)
                ? conds.stream().anyMatch(x -> Boolean.TRUE.equals(x.get("ok")))
                : conds.stream().allMatch(x -> Boolean.TRUE.equals(x.get("ok")));
        boolean forcable = conds.stream().allMatch(x -> Boolean.TRUE.equals(x.get("ok")) || !Boolean.TRUE.equals(x.get("imperative")));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("from", from);
        m.put("to", to);
        m.put("mode", mode);
        m.put("conditions", conds);
        m.put("pret", pret);
        m.put("forcable", forcable);
        return m;
    }

    // ═══ Utilitaires ═══════════════════════════════════════════════════════

    public Campagne campagne(int annee) {
        return campagnes.findByAnnee(annee)
                .orElseThrow(() -> new org.projetweb.projetweb.exception.ResourceNotFoundException(
                        "Campagne", annee));
    }

    private CampagneRubrique ligneRubrique(int annee, String code) {
        for (CampagneRubrique r : rubriques.findByAnnee(annee)) if (r.getCode().equals(code)) return r;
        return new CampagneRubrique(annee, code);
    }

    private void journaliser(int annee, Campagne.Statut etape, Compte acteur, String motif, boolean forcee) {
        CampagneEtape e = new CampagneEtape();
        e.setAnnee(annee);
        e.setEtape(etape);
        e.setAuteur(acteur == null ? null : acteur.getEmail());
        e.setMotif(motif);
        e.setForcee(forcee);
        etapes.save(e);
    }

    private void exigerGestion(Compte acteur) {
        if (!AdminAccess.canManageCampaigns(acteur)) {
            throw new AccessDeniedException("Réservé au super-administrateur et au directeur.");
        }
    }

    private <T> List<T> charger(Class<T> cls) {
        return em.createQuery("select x from " + cls.getSimpleName() + " x", cls).getResultList();
    }

    private static LocalDate date(String s) {
        return s == null || s.isBlank() ? null : LocalDate.parse(s.substring(0, 10));
    }

    private static String iso(LocalDate d) {
        return d == null ? null : d.toString();
    }

    // ═══ Corps de requêtes ═════════════════════════════════════════════════

    public record Resp(String nom, String slug) {}
    public record RubReq(String code, Resp responsable, Boolean neant) {}
    public record RelReq(Boolean actives, List<Integer> joursAvant) {}
    public record SettingsReq(String ouverture, String finSaisie, String finRevue, String cloturePrevue,
                              String arreteBudget, List<RubReq> rubriques, RelReq relances) {}
}
