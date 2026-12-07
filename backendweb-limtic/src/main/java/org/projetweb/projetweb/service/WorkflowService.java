package org.projetweb.projetweb.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.FormulaireResumeDto;
import org.projetweb.projetweb.dto.MembreDtos.FormulaireStatutDto;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.*;
import org.projetweb.projetweb.model.rapport.EvenementLigne.Type;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.service.rapport.GardeCampagne;
import org.projetweb.projetweb.service.rapport.HistoriqueLignes;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional
public class WorkflowService {

    /** Categories de formulaires (cahier des charges : /api/forms/{categorie}). */
    private static final Map<String, Class<? extends FormulaireBase>> CATEGORIES = new LinkedHashMap<>();

    static {
        CATEGORIES.put("chercheurs", Chercheur.class);            // F3
        CATEGORIES.put("doctorants", Doctorant.class);            // F4
        CATEGORIES.put("cadres", CadreEquivalent.class);          // F5
        CATEGORIES.put("masteriens", Masterien.class);            // F6
        CATEGORIES.put("habilitations", Habilitation.class);      // F12
        CATEGORIES.put("theses", These.class);                    // F13
        CATEGORIES.put("masters-soutenus", MasterSoutenu.class);  // F14
        // Rapport d'activite (phase 3, partie Yassine)
        CATEGORIES.put("resumes", ResumeRapport.class);           // F2
        CATEGORIES.put("ouvrages", Ouvrage.class);                // F8
        CATEGORIES.put("brevets", Brevet.class);                  // F10
        CATEGORIES.put("obtentions", ObtentionVegetale.class);    // F11
        CATEGORIES.put("budgets", BudgetRapport.class);           // F18
        CATEGORIES.put("lignes-rapport", LigneRapport.class);     // F1, F7, F9, F15, F16, F17
    }

    /** Categorie d'un enregistrement (cle de /api/forms/{categorie}). */
    public static String categorieDe(FormulaireBase f) {
        for (Map.Entry<String, Class<? extends FormulaireBase>> e : CATEGORIES.entrySet()) {
            if (e.getValue().isInstance(f)) return e.getKey();
        }
        throw new IllegalArgumentException("Type d'enregistrement inconnu : " + f.getClass().getSimpleName());
    }

    public static boolean categorieConnue(String categorie) {
        return CATEGORIES.containsKey(categorie);
    }

    @PersistenceContext
    private EntityManager em;

    private final ChercheurRepository chercheurRepository;
    /** Etape de la campagne de l'annee de l'enregistrement (aucune contrainte sans campagne). */
    private final GardeCampagne garde;
    private final HistoriqueLignes historique;
    private final AuditService audit;

    // ─── Actions du workflow ───────────────────────────────────────────────

    public FormulaireStatutDto soumettre(String categorie, Long id, Compte acteur) {
        FormulaireBase f = charger(categorie, id);

        if (!acteur.getRole().estStaff() && !estAuteur(f, acteur)) {
            throw new AccessDeniedException("Vous ne pouvez soumettre que vos propres enregistrements.");
        }
        if (actuel(f) != StatutValidation.BROUILLON) {
            throw new IllegalArgumentException(
                    "Seul un brouillon peut être soumis (statut actuel : " + actuel(f) + ").");
        }
        garde.verifierSoumission(f.getAnneeReference(), f.getMotifRejet() != null, GardeCampagne.identiteParDirecteur(f, acteur));
        List<String> manquants = champsManquants(f);
        if (!manquants.isEmpty()) {
            throw new IllegalArgumentException(
                    "Champs obligatoires manquants : " + String.join(", ", manquants) + ".");
        }
        f.setStatutValidation(StatutValidation.SOUMIS);
        f.setMotifRejet(null);
        historique.ajouter(categorie, f, Type.SOUMIS, acteur, null);
        journaliser(ActionAudit.MODIFICATION, categorie, f, acteur, null, StatutValidation.BROUILLON);
        return statut(categorie, f);
    }

    public FormulaireStatutDto valider(String categorie, Long id, Compte acteur) {
        FormulaireBase f = charger(categorie, id);
        verifierJuge(f, acteur, "valider");
        if (actuel(f) != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seul un enregistrement soumis peut être validé (statut actuel : " + actuel(f) + ").");
        }
        garde.verifierJugement(f.getAnneeReference(), GardeCampagne.identiteParDirecteur(f, acteur));
        f.setStatutValidation(StatutValidation.VALIDE);
        f.setValidePar(acteur.getEmail());
        f.setValideLe(LocalDateTime.now());
        f.setMotifRejet(null);
        historique.ajouter(categorie, f, Type.VALIDE, acteur, null);
        journaliser(ActionAudit.VALIDATION, categorie, f, acteur, null, StatutValidation.SOUMIS);
        return statut(categorie, f);
    }

    /** Soumis -> Brouillon avec motif obligatoire ; l'auteur ne rejette pas sa propre saisie (sauf directeur). */
    public FormulaireStatutDto rejeter(String categorie, Long id, String motif, Compte acteur) {
        if (motif == null || motif.isBlank()) {
            throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
        }
        FormulaireBase f = charger(categorie, id);
        verifierJuge(f, acteur, "rejeter");
        if (actuel(f) != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seul un enregistrement soumis peut être rejeté (statut actuel : " + actuel(f) + ").");
        }
        garde.verifierJugement(f.getAnneeReference());
        f.setStatutValidation(StatutValidation.BROUILLON);
        f.setMotifRejet(motif.trim());
        f.setValidePar(null);
        f.setValideLe(null);
        historique.ajouter(categorie, f, Type.REJETE, acteur, motif);
        journaliser(ActionAudit.REJET, categorie, f, acteur, motif.trim(), StatutValidation.SOUMIS);
        return statut(categorie, f);
    }

    /** Soumis -> Brouillon, par l'auteur de la saisie, tant que la saisie est ouverte. */
    public FormulaireStatutDto retirer(String categorie, Long id, Compte acteur) {
        FormulaireBase f = charger(categorie, id);
        if (!estAuteur(f, acteur)) {
            throw new AccessDeniedException("Seul l'auteur de la saisie peut retirer une ligne soumise.");
        }
        if (actuel(f) != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seul un enregistrement soumis peut être retiré (statut actuel : " + actuel(f) + ").");
        }
        garde.verifierRetrait(f.getAnneeReference());
        f.setStatutValidation(StatutValidation.BROUILLON);
        historique.ajouter(categorie, f, Type.BROUILLON, acteur, null);
        journaliser(ActionAudit.MODIFICATION, categorie, f, acteur, "Retrait de la soumission", StatutValidation.SOUMIS);
        return statut(categorie, f);
    }

    /**
     * Auteur d'une saisie : le compte qui l'a creee, ou le chercheur proprietaire (directeur de these,
     * encadrant, titulaire...). Sert au controle de propriete et a l'interdiction de l'auto-validation.
     */
    @Transactional(readOnly = true)
    public boolean estAuteur(FormulaireBase f, Compte acteur) {
        if (acteur == null) return false;
        if (acteur.getEmail() != null && acteur.getEmail().equalsIgnoreCase(f.getCreePar())) return true;
        if (acteur.getId() == null) return false;
        return chercheurRepository.findByCompteId(acteur.getId()).map(c -> estProprietaire(f, c)).orElse(false);
    }

    /** Fiche chercheur liée au compte, s'il en a une. */
    @Transactional(readOnly = true)
    public java.util.Optional<Long> chercheurDe(Compte compte) {
        if (compte == null || compte.getId() == null) return java.util.Optional.empty();
        return chercheurRepository.findByCompteId(compte.getId()).map(Chercheur::getId);
    }

    /** Validation et rejet : administrateur ou directeur, jamais sur sa propre saisie sauf le directeur. */
    private void verifierJuge(FormulaireBase f, Compte acteur, String action) {
        if (acteur == null || !acteur.getRole().estStaff()) {
            throw new AccessDeniedException("Seuls l'administration et la direction peuvent " + action + " une ligne.");
        }
        if (acteur.getRole() != Role.ROLE_DIRECTEUR && estAuteur(f, acteur)) {
            throw new AccessDeniedException("Vous ne pouvez pas " + action
                    + " votre propre saisie : un autre administrateur ou le directeur doit le faire.");
        }
    }

    /** Journal d'audit : changement de statut d'une fiche ou d'une ligne du rapport. */
    private void journaliser(ActionAudit action, String categorie, FormulaireBase f, Compte acteur, String motif,
                             StatutValidation avant) {
        TypeAudit type = TypeAudit.deCategorie(categorie);
        Object element = type == TypeAudit.RAPPORT ? categorie + "-" + f.getId() : f.getId();
        String libelle = libelle(f) + (f.getAnneeReference() == null ? "" : " (" + f.getAnneeReference() + ")");
        audit.enregistrer(EvenementAudit.de(action, type, element, libelle).par(acteur).motif(motif)
                .avant(DonneesAudit.etat("statut", avant.name()))
                .apres(DonneesAudit.etat("statut", actuel(f).name(), "motifRejet", f.getMotifRejet())));
    }

    // ─── Verrouillage (utilise par la cloture de campagne de Yassine) ──────

    /** Passe a VERROUILLE tous les enregistrements VALIDE de l'annee. Retourne leur nombre. */
    public int verrouillerAnnee(int annee) {
        return verrouillerAnnee(annee, null);
    }

    public int verrouillerAnnee(int annee, Compte acteur) {
        return changerStatutAnnee(annee, StatutValidation.VALIDE, StatutValidation.VERROUILLE, Type.VERROUILLE, acteur, null);
    }

    /** Reouverture d'une campagne : VERROUILLE -> VALIDE. */
    public int rouvrirAnnee(int annee) {
        return rouvrirAnnee(annee, null);
    }

    public int rouvrirAnnee(int annee, Compte acteur) {
        return changerStatutAnnee(annee, StatutValidation.VERROUILLE, StatutValidation.VALIDE, Type.VALIDE, acteur,
                MOTIF_REOUVERTURE);
    }

    /** Motif des entrees d historique ecrites a la reouverture (distinctes des validations). */
    public static final String MOTIF_REOUVERTURE = "Réouverture de la campagne";

    private int changerStatutAnnee(int annee, StatutValidation de, StatutValidation vers, Type type, Compte acteur,
                                   String motif) {
        int n = 0;
        for (Map.Entry<String, Class<? extends FormulaireBase>> e : CATEGORIES.entrySet()) {
            for (FormulaireBase f : em.createQuery("select f from " + e.getValue().getSimpleName()
                    + " f where f.anneeReference = :a", e.getValue()).setParameter("a", annee).getResultList()) {
                if (actuel(f) == de) {
                    f.setStatutValidation(vers);
                    historique.ajouter(e.getKey(), f, type, acteur, motif);
                    n++;
                }
            }
        }
        return n;
    }

    // ─── Garde a appeler avant toute modification d'un enregistrement ──────

    /** Refuse la modification d'un verrouille ; remet un soumis/valide en brouillon. */
    public void preparerModification(FormulaireBase f) {
        StatutValidation s = actuel(f);
        if (s == StatutValidation.VERROUILLE) {
            throw new IllegalArgumentException(
                    "Enregistrement verrouillé : la campagne doit être rouverte pour le modifier.");
        }
        if (s == StatutValidation.SOUMIS || s == StatutValidation.VALIDE) {
            f.setStatutValidation(StatutValidation.BROUILLON);
            f.setValidePar(null);
            f.setValideLe(null);
        }
    }

    // ─── Liste de suivi (ecran "en attente de validation") ─────────────────

    @Transactional(readOnly = true)
    public List<FormulaireResumeDto> resume(String categorie, StatutValidation statut, Integer annee) {
        List<FormulaireResumeDto> out = new ArrayList<>();
        for (Map.Entry<String, Class<? extends FormulaireBase>> e : CATEGORIES.entrySet()) {
            if (categorie != null && !categorie.isBlank() && !e.getKey().equals(categorie)) continue;
            for (FormulaireBase f : tous(e.getValue())) {
                if (statut != null && actuel(f) != statut) continue;
                if (annee != null && !annee.equals(f.getAnneeReference())) continue;
                out.add(new FormulaireResumeDto(e.getKey(), f.getId(), libelle(f),
                        actuel(f), f.getAnneeReference(), f.getCreePar()));
            }
        }
        return out;
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    /** Enregistrement d'une categorie ; 400 si la categorie est inconnue, 404 s'il n'existe pas. */
    @Transactional(readOnly = true)
    public FormulaireBase trouver(String categorie, Long id) {
        return charger(categorie, id);
    }

    private FormulaireBase charger(String categorie, Long id) {
        Class<? extends FormulaireBase> cls = CATEGORIES.get(categorie);
        if (cls == null) {
            throw new IllegalArgumentException("Catégorie inconnue : " + categorie
                    + " (attendues : " + String.join(", ", CATEGORIES.keySet()) + ").");
        }
        FormulaireBase f = em.find(cls, id);
        if (f == null) throw new ResourceNotFoundException(categorie, id);
        return f;
    }

    private List<FormulaireBase> tous(Class<? extends FormulaireBase> cls) {
        return new ArrayList<>(em.createQuery("select f from " + cls.getSimpleName() + " f", cls)
                .getResultList());
    }

    private StatutValidation actuel(FormulaireBase f) {
        return f.getStatutValidation() == null ? StatutValidation.BROUILLON : f.getStatutValidation();
    }

    private FormulaireStatutDto statut(String categorie, FormulaireBase f) {
        return new FormulaireStatutDto(categorie, f.getId(), actuel(f), f.getAnneeReference(),
                f.getMotifRejet(), f.getValidePar(), f.getValideLe());
    }

    private boolean estProprietaire(FormulaireBase f, Chercheur c) {
        Long id = c.getId();
        if (f instanceof Doctorant d) {
            return d.getDirecteurs().stream().anyMatch(x -> x.getId().equals(id));
        }
        if (f instanceof Masterien m) {
            return m.getEncadrants().stream().anyMatch(x -> x.getId().equals(id));
        }
        if (f instanceof These t) {
            return t.getEncadrants().stream().anyMatch(x -> x.getId().equals(id));
        }
        if (f instanceof MasterSoutenu ms) {
            return ms.getEncadrants().stream().anyMatch(x -> x.getId().equals(id));
        }
        if (f instanceof Habilitation h) {
            return (h.getTitulaire() != null && id.equals(h.getTitulaire().getId()))
                    || (h.getEncadreur() != null && id.equals(h.getEncadreur().getId()));
        }
        if (f instanceof Chercheur ch) {
            return id.equals(ch.getId()); // F3 : chacun voit et soumet sa propre fiche ; l'administration valide
        }
        return false; // cadres (F5) : administrateur seulement
    }

    private String libelle(FormulaireBase f) {
        if (f instanceof Chercheur ch) {
            return ch.getCompte() == null ? "" : ch.getCompte().getNom() + " " + ch.getCompte().getPrenom();
        }
        if (f instanceof Doctorant d) return d.getNom() + " " + d.getPrenom();
        if (f instanceof CadreEquivalent ca) return ca.getNom() + " " + ca.getPrenom();
        if (f instanceof Masterien m) return m.getNom() + " " + m.getPrenom();
        if (f instanceof These t) {
            if (!vide(t.getTitre())) return t.getTitre();
            return "Thèse de " + (t.getDoctorant() == null ? "?" : t.getDoctorant().getNom());
        }
        if (f instanceof MasterSoutenu ms) {
            return "Mastère de " + (ms.getEtudiant() == null ? "?" : ms.getEtudiant().getNom());
        }
        if (f instanceof Habilitation h) return h.getTitre() == null ? "" : h.getTitre();
        if (f instanceof ResumeRapport r) return "Résumé " + r.getAnneeReference();
        if (f instanceof BudgetRapport b) return "Budget " + b.getAnneeReference();
        if (f instanceof Ouvrage o) return o.getTitre() == null ? "" : o.getTitre();
        if (f instanceof Brevet b) return b.getTitre() == null ? "" : b.getTitre();
        if (f instanceof ObtentionVegetale o) return o.getDenomination() == null ? "" : o.getDenomination();
        if (f instanceof LigneRapport l) return "Ligne " + l.getSection() + " #" + l.getRefId();
        return "";
    }

    /** Champs obligatoires a la soumission (cahier des charges, chapitre 14). */
    private List<String> champsManquants(FormulaireBase f) {
        List<String> m = new ArrayList<>();
        if (f instanceof Chercheur ch) {
            if (ch.getCompte() == null || vide(ch.getCompte().getNom())) m.add("nom");
            if (ch.getCompte() == null || vide(ch.getCompte().getPrenom())) m.add("prénom");
            if (vide(ch.getCin())) m.add("CIN");
            if (vide(ch.getGrade())) m.add("grade");
            if (ch.getEtablissement() == null) m.add("établissement");
            if (ch.getDateEntree() == null) m.add("date d'entrée");
        } else if (f instanceof Doctorant d) {
            if (vide(d.getCin())) m.add("CIN");
            if (d.getEtablissement() == null) m.add("établissement");
            if (vide(d.getSujetThese())) m.add("sujet de thèse");
            if (d.getDirecteurs().isEmpty()) m.add("directeur de thèse");
            if (d.getAnneePremiereInscription() == null) m.add("année de première inscription");
            if (d.getStatut() == org.projetweb.projetweb.model.enums.StatutDoctorant.SOUTENU
                    && d.getDateSoutenance() == null) m.add("date de soutenance");
        } else if (f instanceof CadreEquivalent ca) {
            if (vide(ca.getCin())) m.add("CIN");
            if (ca.getEtablissement() == null) m.add("établissement");
            if (vide(ca.getGrade())) m.add("grade");
            if (ca.getDateEntree() == null) m.add("date d'entrée");
        } else if (f instanceof Masterien ma) {
            if (vide(ma.getCin())) m.add("CIN");
            if (ma.getEtablissement() == null) m.add("établissement");
            if (vide(ma.getSujetMemoire())) m.add("sujet de mémoire");
            if (ma.getEncadrants().isEmpty()) m.add("encadrant");
            if (ma.getAnneePremiereInscription() == null) m.add("année de première inscription");
            if (ma.getStatut() == org.projetweb.projetweb.model.enums.StatutMasterien.DIPLOME
                    && ma.getDateSoutenance() == null) m.add("date de soutenance");
        } else if (f instanceof These t) {
            if (vide(t.getTitre())) m.add("titre");
            if (t.getAnneeSoutenance() == null) m.add("année de soutenance");
            if (t.getAnneePremiereInscription() == null) m.add("année de première inscription");
            if (vide(t.getSujet())) m.add("sujet");
            if (t.getEncadrants().isEmpty()) m.add("encadrant");
            if (t.getDoctorant() == null) m.add("doctorant");
        } else if (f instanceof MasterSoutenu ms) {
            if (ms.getAnneeSoutenance() == null) m.add("année de soutenance");
            if (ms.getAnneePremiereInscription() == null) m.add("année de première inscription");
            if (vide(ms.getSujet())) m.add("sujet");
            if (ms.getEncadrants().isEmpty()) m.add("encadrant");
            if (ms.getEtudiant() == null) m.add("étudiant");
        } else if (f instanceof Habilitation h) {
            if (vide(h.getTitre())) m.add("titre");
            if (h.getTitulaire() == null) m.add("titulaire");
            if (h.getAnneeSoutenance() == null) m.add("année de soutenance");
            if (h.getEncadreur() == null) m.add("encadreur");
            if (h.getNature() == null) m.add("nature");
        } else if (f instanceof ResumeRapport r) {
            if (vide(r.getHistorique())) m.add("historique");
            if (vide(r.getThematiques())) m.add("thématiques");
            if (vide(r.getBilan())) m.add("bilan");
        } else if (f instanceof BudgetRapport b) {
            if (b.getLignes().isEmpty()) m.add("au moins une rubrique budgétaire");
        } else if (f instanceof Ouvrage o) {
            if (vide(o.getTitre())) m.add("titre");
            if (vide(o.getAuteurs())) m.add("auteurs");
            if (vide(o.getEditeur())) m.add("éditeur");
            if (o.getAnnee() == null) m.add("année");
            if (vide(o.getIsbn())) m.add("ISBN");
        } else if (f instanceof Brevet b) {
            if (vide(b.getTitre())) m.add("titre");
            if (vide(b.getInventeurs())) m.add("inventeurs");
            if (vide(b.getOffice())) m.add("office");
            if (vide(b.getNumero())) m.add("numéro de dépôt");
            if (b.getDate() == null) m.add("date de dépôt");
            if (vide(b.getStatut())) m.add("statut");
        } else if (f instanceof ObtentionVegetale o) {
            if (vide(o.getDenomination())) m.add("dénomination");
            if (vide(o.getEspece())) m.add("espèce");
            if (vide(o.getObtenteurs())) m.add("obtenteurs");
            if (vide(o.getNumero())) m.add("numéro");
            if (o.getDate() == null) m.add("date");
        }
        return m;
    }

    private boolean vide(String s) {
        return s == null || s.isBlank();
    }
}