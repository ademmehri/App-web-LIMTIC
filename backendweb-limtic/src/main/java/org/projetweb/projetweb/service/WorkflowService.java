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
import org.projetweb.projetweb.repository.ChercheurRepository;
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
        // Ajout (Ahmed) : production scientifique, formulaires F7-F11 (voir FormulaireValidable)
        CATEGORIES.put("publications", Publication.class);        // F7 et F9 (vues de /api/publications)
        CATEGORIES.put("ouvrages", Ouvrage.class);                // F8
        CATEGORIES.put("brevets", Brevet.class);                  // F10
        CATEGORIES.put("obtentions-vegetales", ObtentionVegetale.class); // F11
    }

    @PersistenceContext
    private EntityManager em;

    private final ChercheurRepository chercheurRepository;
    private final PublicationService publicationService; // indexation IA a la validation d'une publication

    // ─── Actions du workflow ───────────────────────────────────────────────

    public FormulaireStatutDto soumettre(String categorie, Long id, Compte acteur) {
        FormulaireBase f = charger(categorie, id);

        if (acteur.getRole() != Role.ROLE_ADMIN) {
            Chercheur c = chercheurRepository.findByCompteId(acteur.getId())
                    .orElseThrow(() -> new AccessDeniedException("Aucune fiche chercheur liée à ce compte."));
            if (!estProprietaire(f, c)) {
                throw new AccessDeniedException("Vous ne pouvez soumettre que vos propres enregistrements.");
            }
        }
        if (actuel(f) != StatutValidation.BROUILLON) {
            throw new IllegalArgumentException(
                    "Seul un brouillon peut être soumis (statut actuel : " + actuel(f) + ").");
        }
        List<String> manquants = champsManquants(f);
        if (!manquants.isEmpty()) {
            throw new IllegalArgumentException(
                    "Champs obligatoires manquants : " + String.join(", ", manquants) + ".");
        }
        f.setStatutValidation(StatutValidation.SOUMIS);
        f.setMotifRejet(null);
        return statut(categorie, f);
    }

    public FormulaireStatutDto valider(String categorie, Long id, Compte acteur) {
        FormulaireBase f = charger(categorie, id);
        if (actuel(f) != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seul un enregistrement soumis peut être validé (statut actuel : " + actuel(f) + ").");
        }
        f.setStatutValidation(StatutValidation.VALIDE);
        f.setValidePar(acteur.getEmail());
        f.setValideLe(LocalDateTime.now());
        f.setMotifRejet(null);
        if (f instanceof Publication p) {
            publicationService.indexerSiPubliee(p);
        }
        return statut(categorie, f);
    }

    public FormulaireStatutDto rejeter(String categorie, Long id, String motif) {
        FormulaireBase f = charger(categorie, id);
        if (motif == null || motif.isBlank()) {
            throw new IllegalArgumentException("Le motif de rejet est obligatoire.");
        }
        if (actuel(f) != StatutValidation.SOUMIS) {
            throw new IllegalArgumentException(
                    "Seul un enregistrement soumis peut être rejeté (statut actuel : " + actuel(f) + ").");
        }
        f.setStatutValidation(StatutValidation.BROUILLON);
        f.setMotifRejet(motif.trim());
        f.setValidePar(null);
        f.setValideLe(null);
        return statut(categorie, f);
    }

    // ─── Verrouillage (utilise par la cloture de campagne de Yassine) ──────

    /** Passe a VERROUILLE tous les enregistrements VALIDE de l'annee. Retourne leur nombre. */
    public int verrouillerAnnee(int annee) {
        return changerStatutAnnee(annee, StatutValidation.VALIDE, StatutValidation.VERROUILLE);
    }

    /** Reouverture d'une campagne : VERROUILLE -> VALIDE. */
    public int rouvrirAnnee(int annee) {
        return changerStatutAnnee(annee, StatutValidation.VERROUILLE, StatutValidation.VALIDE);
    }

    private int changerStatutAnnee(int annee, StatutValidation de, StatutValidation vers) {
        int n = 0;
        for (Class<? extends FormulaireBase> cls : CATEGORIES.values()) {
            for (FormulaireBase f : tous(cls)) {
                if (actuel(f) == de && Objects.equals(f.getAnneeReference(), annee)) {
                    f.setStatutValidation(vers);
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
        if (f instanceof FormulaireValidable v) return v.estProprietaireFormulaire(c);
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
        return false; // chercheurs (F3) et cadres (F5) : administrateur seulement
    }

    private String libelle(FormulaireBase f) {
        if (f instanceof FormulaireValidable v) return v.libelleFormulaire();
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
        return "";
    }

    /** Champs obligatoires a la soumission (cahier des charges, chapitre 14). */
    private List<String> champsManquants(FormulaireBase f) {
        if (f instanceof FormulaireValidable v) return v.champsManquantsFormulaire();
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
        }
        return m;
    }

    private boolean vide(String s) {
        return s == null || s.isBlank();
    }
}