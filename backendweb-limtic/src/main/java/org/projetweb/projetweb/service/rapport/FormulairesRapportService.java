package org.projetweb.projetweb.service.rapport;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.projetweb.projetweb.dto.RapportDtos.FormulaireDtos.*;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Ligne;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.FormulaireBase;
import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.*;
import org.projetweb.projetweb.model.rapport.LigneBudget;
import org.projetweb.projetweb.model.rapport.EvenementLigne.Type;
import org.projetweb.projetweb.repository.ModeratorRepository.ConventionRepository;
import org.projetweb.projetweb.repository.rapport.BudgetRapportRepository;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.repository.rapport.LigneRapportRepository;
import org.projetweb.projetweb.repository.rapport.ResumeRapportRepository;
import org.projetweb.projetweb.service.ModeratorService.ConventionService;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import java.util.*;

/**
 * Formulaires propres au rapport (/api/forms/{code}) : F2 Résumé, F8 Ouvrages, F10 Brevets, F11 Obtentions
 * végétales, F16 Conventions (entité {@link Convention} de Brahim) et F18 Budget. Le cycle de validation
 * passe par le WorkflowService ; l'étape de la campagne est vérifiée par {@link GardeCampagne} :
 * création pendant la saisie, modification d'un brouillon, d'une ligne rejetée ou validée (une ligne validée
 * modifiée repasse « Soumis »), pendant la revue seulement d'une ligne rejetée ; une ligne soumise se retire
 * avant d'être modifiée.
 */
@Service
@Transactional
public class FormulairesRapportService {

    /** Rubriques saisies ligne par ligne par POST /api/forms/{code}. */
    public static final Set<String> TABLES = Set.of("F8", "F10", "F11", "F16");

    @PersistenceContext
    private EntityManager em;

    private final LignesRapportService lignes;
    private final WorkflowService workflow;
    private final GardeCampagne garde;
    private final HistoriqueLignes historique;
    private final CampagneRapportRepository campagnes;
    private final ResumeRapportRepository resumes;
    private final BudgetRapportRepository budgets;
    private final LigneRapportRepository lignesRapport;
    private final ConventionRepository conventions;
    private final ConventionService conventionService;
    private final JournalRapport journal;

    public FormulairesRapportService(LignesRapportService lignes, WorkflowService workflow, GardeCampagne garde,
                                     HistoriqueLignes historique, CampagneRapportRepository campagnes,
                                     ResumeRapportRepository resumes, BudgetRapportRepository budgets,
                                     LigneRapportRepository lignesRapport, ConventionRepository conventions,
                                     ConventionService conventionService, JournalRapport journal) {
        this.lignes = lignes;
        this.workflow = workflow;
        this.garde = garde;
        this.historique = historique;
        this.campagnes = campagnes;
        this.resumes = resumes;
        this.budgets = budgets;
        this.lignesRapport = lignesRapport;
        this.conventions = conventions;
        this.conventionService = conventionService;
        this.journal = journal;
    }

    // ─── F8, F10, F11, F16 ─────────────────────────────────────────────────

    public Ligne creer(String code, SaisieRequest r, Compte acteur) {
        String c = table(code);
        int annee = r.annee();
        garde.verifierCreation(annee);
        Map<String, String> v = r.valeurs();
        FormulaireBase f;
        String categorie;
        if (c.equals("F16")) {
            Convention conv = new Convention();
            remplirConvention(conv, v, annee);
            if (conventions.existsByReference(conv.getReference())) {
                throw new RegleRapportException("REFERENCE_EXISTANTE",
                        "Une convention de référence « " + conv.getReference() + " » existe déjà.");
            }
            conv = conventions.save(conv);
            f = lignesRapport.save(new LigneRapport(annee, "F16", conv.getId(), acteur.getEmail()));
            categorie = Rubriques.LIGNES_RAPPORT;
        } else {
            f = switch (c) {
                case "F8" -> new Ouvrage();
                case "F10" -> new Brevet();
                default -> new ObtentionVegetale();
            };
            remplir(f, v);
            f.setAnneeReference(annee);
            f.setCreePar(acteur.getEmail());
            em.persist(f);
            categorie = WorkflowService.categorieDe(f);
        }
        historique.ajouter(categorie, f, Type.CREE, acteur, null);
        Ligne cree = relire(annee, categorie + "-" + f.getId(), acteur);
        journal.enregistrer("CREATION", annee, cree.id(), acteur, null, false, null, cree.valeurs());
        return cree;
    }

    public Ligne modifier(String code, String id, SaisieRequest r, Compte acteur) {
        String c = table(code);
        int annee = r.annee();
        Source s = source(annee, c, id);
        FormulaireBase f = s.entite();
        Map<String, String> avant = relire(annee, s.id(), acteur).valeurs();
        boolean etaitValide = preparerEdition(f, annee, acteur);
        if (c.equals("F16")) {
            Convention conv = convention(f);
            String ancienne = conv.getReference();
            remplirConvention(conv, r.valeurs(), annee);
            if (!Objects.equals(ancienne, conv.getReference()) && conventions.existsByReference(conv.getReference())) {
                throw new RegleRapportException("REFERENCE_EXISTANTE",
                        "Une convention de référence « " + conv.getReference() + " » existe déjà.");
            }
        } else {
            remplir(f, r.valeurs());
        }
        apresEdition(s.categorie(), f, etaitValide, acteur);
        Ligne modifiee = relire(annee, s.id(), acteur);
        journal.enregistrer("MODIFICATION", annee, s.id(), acteur, null, false, avant, modifiee.valeurs());
        return modifiee;
    }

    public void supprimer(String code, String id, int annee, Compte acteur) {
        String c = table(code);
        Source s = source(annee, c, id);
        FormulaireBase f = s.entite();
        verifierAuteurOuStaff(f, acteur);
        garde.verifierSuppression(annee);
        String etat = LignesRapportService.etat(f);
        if (!etat.equals("BROUILLON") && !etat.equals("REJETE")) {
            throw new RegleRapportException("ETAT_LIGNE", "Seule une ligne en brouillon ou rejetée peut être supprimée.");
        }
        Map<String, String> avant = relire(annee, s.id(), acteur).valeurs();
        if (c.equals("F16")) {
            Long conventionId = ((LigneRapport) f).getRefId();
            lignesRapport.delete((LigneRapport) f);
            conventionService.supprimer(conventionId);
        } else {
            em.remove(f);
        }
        journal.enregistrer("SUPPRESSION", annee, s.id(), acteur, null, false, avant, null);
    }

    /** POST /api/forms/F16/{id}/fichiers/fichier : convention signée (PDF), stockée par le service de Brahim. */
    public FichierEnvoye envoyerFichier(String code, String id, String champ, int annee, MultipartFile fichier,
                                        Compte acteur) {
        if (!"F16".equals(table(code)) || !"fichier".equals(champ)) {
            throw new IllegalArgumentException("Seule la convention signée (F16, champ « fichier ») accepte un fichier.");
        }
        if (fichier == null || fichier.isEmpty()) throw new IllegalArgumentException("Fichier manquant.");
        if (fichier.getSize() > 10L * 1024 * 1024) throw new IllegalArgumentException("PDF de 10 Mo au plus.");
        Source s = source(annee, "F16", id);
        boolean etaitValide = preparerEdition(s.entite(), annee, acteur);
        Long conventionId = ((LigneRapport) s.entite()).getRefId();
        conventionService.ajouterPdf(conventionId, fichier);
        apresEdition(s.categorie(), s.entite(), etaitValide, acteur);
        return new FichierEnvoye("/api/moderateur/conventions/" + conventionId + "/pdf");
    }

    // ─── F2 ────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Resume resume(int annee) {
        exigerCampagne(annee);
        return resumes.findByAnneeReference(annee).map(this::resumeDto)
                .orElse(new Resume(annee, "", "", "", "BROUILLON", null, null, null));
    }

    private static Map<String, String> textes(String historique, String thematiques, String bilan) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("historique", historique);
        m.put("thematiques", thematiques);
        m.put("bilan", bilan);
        return m;
    }

    public Resume enregistrerResume(ResumeRequest r, Compte acteur) {
        int annee = r.annee();
        verifierRedacteur(annee, "F2", acteur);
        String h = texte(r.historique(), "historique"), t = texte(r.thematiques(), "thématiques"), b = texte(r.bilan(), "bilan");
        ResumeRapport res = resumes.findByAnneeReference(annee).orElse(null);
        boolean etaitValide = false;
        Map<String, String> avantResume = res == null ? null : textes(res.getHistorique(), res.getThematiques(), res.getBilan());
        if (res == null) {
            garde.verifierCreation(annee);
            res = new ResumeRapport();
            res.setAnneeReference(annee);
            res.setCreePar(acteur.getEmail());
        } else {
            etaitValide = preparerEdition(res, annee, null);
        }
        res.setHistorique(h);
        res.setThematiques(t);
        res.setBilan(b);
        res.setMisAJourPar(JournalRapport.nomAffiche(acteur));
        boolean nouveau = res.getId() == null;
        res = resumes.save(res);
        if (nouveau) historique.ajouter("resumes", res, Type.CREE, acteur, null);
        else apresEdition("resumes", res, etaitValide, acteur);
        if (Boolean.TRUE.equals(r.soumettre()) && LignesRapportService.etat(res).matches("BROUILLON|REJETE")) {
            workflow.soumettre("resumes", res.getId(), acteur);
        }
        journal.enregistrer("F2", annee, "resume", acteur, null, false, avantResume, textes(h, t, b));
        return resumeDto(res);
    }

    // ─── F18 ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Budget budget(int annee) {
        CampagneRapport c = exigerCampagne(annee);
        return budgets.findByAnneeReference(annee).map(b -> budgetDto(b, c))
                .orElse(budgetDto(null, c));
    }

    public Budget enregistrerBudget(BudgetRequest r, Compte acteur) {
        int annee = r.annee();
        CampagneRapport c = exigerCampagne(annee);
        verifierRedacteur(annee, "F18", acteur);
        Set<String> vues = new HashSet<>();
        List<LigneBudget> nouvelles = new ArrayList<>();
        for (LigneBudgetRequest l : r.lignes()) {
            String rubrique = l.rubrique().trim();
            if (!vues.add(RapportService.normaliser(rubrique))) {
                throw new IllegalArgumentException("Rubrique budgétaire en double : " + rubrique + ".");
            }
            nouvelles.add(new LigneBudget(rubrique, montant(l.alloue()), montant(l.engage())));
        }
        BudgetRapport b = budgets.findByAnneeReference(annee).orElse(null);
        Map<String, Object> avantBudget = b == null ? null : DonneesAudit.etat("lignes", new ArrayList<>(b.getLignes()));
        boolean etaitValide = false;
        if (b == null) {
            garde.verifierCreation(annee);
            b = new BudgetRapport();
            b.setAnneeReference(annee);
            b.setCreePar(acteur.getEmail());
        } else {
            etaitValide = preparerEdition(b, annee, null);
        }
        b.getLignes().clear();
        b.getLignes().addAll(nouvelles);
        b.setMisAJourPar(JournalRapport.nomAffiche(acteur));
        boolean nouveau = b.getId() == null;
        b = budgets.save(b);
        if (nouveau) historique.ajouter("budgets", b, Type.CREE, acteur, null);
        else apresEdition("budgets", b, etaitValide, acteur);
        if (Boolean.TRUE.equals(r.soumettre()) && LignesRapportService.etat(b).matches("BROUILLON|REJETE")) {
            workflow.soumettre("budgets", b.getId(), acteur);
        }
        journal.enregistrer("F18", annee, "budget", acteur, null, false, avantBudget, DonneesAudit.etat("lignes", nouvelles));
        return budgetDto(b, c);
    }

    // ─── Règles d'édition ──────────────────────────────────────────────────

    /**
     * Vérifie qu'une ligne peut être modifiée et renvoie si elle était validée. {@code acteur} nul : droit déjà
     * vérifié (F2, F18).
     */
    private boolean preparerEdition(FormulaireBase f, int annee, Compte acteur) {
        if (acteur != null) verifierAuteurOuStaff(f, acteur);
        String etat = LignesRapportService.etat(f);
        if (etat.equals("VERROUILLE")) {
            throw new RegleRapportException("ETAT_LIGNE", "Ligne verrouillée : la campagne doit être rouverte pour la modifier.");
        }
        if (etat.equals("SOUMIS")) {
            throw new RegleRapportException("ETAT_LIGNE", "Ligne soumise : retirez-la (ou attendez la validation) avant de la modifier.");
        }
        garde.verifierEdition(annee, etat.equals("REJETE"));
        return etat.equals("VALIDE");
    }

    /** Une ligne validée modifiée repasse « Soumis » (nouvelle validation). */
    private void apresEdition(String categorie, FormulaireBase f, boolean etaitValide, Compte acteur) {
        historique.ajouter(categorie, f, Type.MODIFIE, acteur, null);
        if (etaitValide) {
            f.setStatutValidation(StatutValidation.SOUMIS);
            f.setValidePar(null);
            f.setValideLe(null);
            historique.ajouter(categorie, f, Type.SOUMIS, acteur, null);
        }
    }

    private void verifierAuteurOuStaff(FormulaireBase f, Compte acteur) {
        if (!RapportService.staff(acteur) && !workflow.estAuteur(f, acteur)) {
            throw new AccessDeniedException("Seuls l'auteur de la ligne et l'administration peuvent la modifier.");
        }
    }

    /** F2 et F18 : direction (administration) ou responsable de la rubrique désigné dans la campagne. */
    private void verifierRedacteur(int annee, String code, Compte acteur) {
        if (RapportService.staff(acteur)) return;
        String moi = RapportService.normaliser(JournalRapport.nomAffiche(acteur));
        boolean responsable = exigerCampagne(annee).rubrique(code)
                .map(r -> r.getResponsableNom() != null && RapportService.normaliser(r.getResponsableNom()).equals(moi))
                .orElse(false);
        if (!responsable) {
            throw new AccessDeniedException("La rubrique " + code + " est rédigée par la direction ou par son responsable.");
        }
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    private static String table(String code) {
        String c = Rubriques.exiger(code).code();
        if (!TABLES.contains(c)) {
            throw new IllegalArgumentException("La rubrique " + c + " ne se saisit pas ici"
                    + (c.equals("F2") || c.equals("F18") ? " : utilisez PUT /api/forms/" + c + "."
                    : c.equals("F12") ? " : habilitations saisies sur /api/admin/habilitations."
                    : " : ses lignes viennent des données du site."));
        }
        return c;
    }

    /** Ligne d'une rubrique, par son identifiant de ligne (« ouvrages-3 ») ou l'identifiant seul. */
    private Source source(int annee, String code, String id) {
        String complet = id.matches("\\d+") ? Rubriques.exiger(code).categorie() + "-" + id : id;
        Source s = lignes.trouver(annee, complet);
        if (!s.code().equals(code)) throw new ResourceNotFoundException("La ligne " + id + " n'est pas dans la rubrique " + code + ".");
        return s;
    }

    private Ligne relire(int annee, String id, Compte acteur) {
        em.flush();
        return lignes.ligne(lignes.trouver(annee, id), lignes.contexte(annee, acteur));
    }

    private CampagneRapport exigerCampagne(int annee) {
        return campagnes.findByAnnee(annee)
                .orElseThrow(() -> new ResourceNotFoundException("Aucune campagne pour l'année " + annee + "."));
    }

    private Convention convention(FormulaireBase f) {
        Long id = ((LigneRapport) f).getRefId();
        return conventions.findById(id).orElseThrow(() -> new ResourceNotFoundException("convention", id));
    }

    private void remplir(FormulaireBase f, Map<String, String> v) {
        if (f instanceof Ouvrage o) {
            o.setTitre(val(v, "titre", 500));
            o.setAuteurs(val(v, "auteurs", 1000));
            o.setEditeur(val(v, "editeur", 250));
            o.setEdition(val(v, "edition", 100));
            o.setAnnee(annee(v, "annee"));
            String isbn = val(v, "isbn", 30);
            if (isbn != null && !isbn.replaceAll("[\\s-]", "").matches("\\d{9}[\\dXx]|\\d{13}")) {
                throw new IllegalArgumentException("ISBN invalide : 10 ou 13 chiffres, avec ou sans tirets.");
            }
            o.setIsbn(isbn);
        } else if (f instanceof Brevet b) {
            b.setTitre(val(v, "titre", 500));
            b.setInventeurs(val(v, "inventeurs", 1000));
            b.setOffice(val(v, "office", 100));
            b.setNumero(val(v, "numero", 100));
            b.setDate(date(v, "date"));
            b.setStatut(val(v, "statut", 50));
        } else if (f instanceof ObtentionVegetale o) {
            o.setDenomination(val(v, "denomination", 250));
            o.setEspece(val(v, "espece", 250));
            o.setObtenteurs(val(v, "obtenteurs", 1000));
            o.setNumero(val(v, "numero", 100));
            o.setDate(date(v, "date"));
        }
    }

    /** Champs F16 ; la convention doit être en vigueur pendant l'année du rapport. */
    private void remplirConvention(Convention c, Map<String, String> v, int anneeRapport) {
        String reference = val(v, "reference", 255);
        if (reference == null) throw new IllegalArgumentException("La référence de la convention est obligatoire.");
        c.setReference(reference);
        c.setAnnee(annee(v, "annee"));
        c.setType(val(v, "type", 255));
        c.setObjet(val(v, "objet", 5000));
        c.setPartenaire(val(v, "partenaire", 255));
        c.setPays(val(v, "pays", 255));
        c.setDateDebut(date(v, "debut"));
        c.setDateFin(date(v, "fin"));
        if (c.getDateDebut() != null && c.getDateFin() != null && c.getDateFin().isBefore(c.getDateDebut())) {
            throw new IllegalArgumentException("La date de fin doit suivre la date de début.");
        }
        boolean commencee = c.getDateDebut() != null ? c.getDateDebut().getYear() <= anneeRapport
                : c.getAnnee() == null || c.getAnnee() <= anneeRapport;
        boolean enCours = c.getDateFin() == null || c.getDateFin().getYear() >= anneeRapport;
        if (!commencee || !enCours) {
            throw new IllegalArgumentException("La convention n'est pas en vigueur pendant l'année " + anneeRapport + ".");
        }
    }

    private static String val(Map<String, String> v, String cle, int max) {
        String s = v.get(cle);
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        if (s.length() > max) throw new IllegalArgumentException("« " + cle + " » : " + max + " caractères au plus.");
        return s;
    }

    private static Integer annee(Map<String, String> v, String cle) {
        String s = val(v, cle, 4);
        if (s == null) return null;
        if (!s.matches("\\d{4}")) throw new IllegalArgumentException("« " + cle + " » : année sur 4 chiffres attendue.");
        return Integer.valueOf(s);
    }

    private static LocalDate date(Map<String, String> v, String cle) {
        String s = val(v, cle, 10);
        if (s == null) return null;
        try {
            return LocalDate.parse(s);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("« " + cle + " » : date AAAA-MM-JJ attendue.");
        }
    }

    private static String texte(String s, String nom) {
        String t = s == null ? "" : s.trim();
        if (t.length() > ResumeRapport.LONGUEUR_MAX) {
            throw new IllegalArgumentException("« " + nom + " » : " + ResumeRapport.LONGUEUR_MAX
                    + " caractères au plus (" + t.length() + " saisis).");
        }
        return t;
    }

    private static BigDecimal montant(BigDecimal m) {
        return m == null ? null : m.setScale(3, RoundingMode.HALF_UP);
    }

    private Resume resumeDto(ResumeRapport r) {
        String etat = LignesRapportService.etat(r);
        return new Resume(r.getAnneeReference(), nz(r.getHistorique()), nz(r.getThematiques()), nz(r.getBilan()), etat,
                etat.equals("REJETE") ? r.getMotifRejet() : null, r.getMisAJourPar(), r.getDateDerniereModification());
    }

    private Budget budgetDto(BudgetRapport b, CampagneRapport c) {
        if (b == null) {
            return new Budget(c.getAnnee(), List.of(), c.getArreteBudget(), BigDecimal.ZERO, BigDecimal.ZERO,
                    BigDecimal.ZERO, "BROUILLON", null, null, null);
        }
        BigDecimal alloue = BigDecimal.ZERO, engage = BigDecimal.ZERO;
        List<LigneBudgetDto> l = new ArrayList<>();
        for (LigneBudget x : b.getLignes()) {
            l.add(new LigneBudgetDto(
                    x.getRubrique(), x.getAlloue(), x.getEngage(), x.reliquat()));
            if (x.getAlloue() != null) alloue = alloue.add(x.getAlloue());
            if (x.getEngage() != null) engage = engage.add(x.getEngage());
        }
        String etat = LignesRapportService.etat(b);
        return new Budget(b.getAnneeReference(), l, c.getArreteBudget(), alloue, engage, alloue.subtract(engage), etat,
                etat.equals("REJETE") ? b.getMotifRejet() : null, b.getMisAJourPar(), b.getDateDerniereModification());
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
