package org.projetweb.projetweb.service.importation;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ImportDtos.ImportDtos.*;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.importation.ImportLot;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.importation.ImportLotRepository;
import org.projetweb.projetweb.service.*;
import org.projetweb.projetweb.service.csv.CsvUtil;
import org.springframework.scheduling.annotation.Async;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Assistant d'import (/admin/import) : vérification serveur, import en arrière-plan avec suivi, annulation sous
 * 24 h. Les fiches sont créées par l'import d'Iheb ({@link MembreCsvService#importerLigne}) ; leur statut suit les
 * règles du rapport : soumises par l'administrateur (un autre administrateur ou le directeur valide), validées
 * directement si le directeur importe (il peut valider sa propre saisie). Types pris en charge : chercheurs,
 * doctorants, mastériens, cadres, et leurs feuilles d'un classeur « rapport ».
 */
@Service
public class ImportAssistantService {

    public static final Duration ANNULATION = Duration.ofHours(24);

    private final MembreCsvService csv;
    private final CinService cins;
    private final CompteRepository comptes;
    private final GradeCorpsService gradeCorps;
    private final WorkflowService workflow;
    private final ImportLotRepository lots;
    private final ChercheurService chercheurs;
    private final DoctorantService doctorants;
    private final MasterienService masteriens;
    private final CadreEquivalentService cadres;
    private final AuditService audit;
    private final Map<String, TacheImport> taches = new ConcurrentHashMap<>();

    /** Proxy de ce service (appel asynchrone de {@link #executer}). */
    @org.springframework.beans.factory.annotation.Autowired
    @org.springframework.context.annotation.Lazy
    private ImportAssistantService self;

    public ImportAssistantService(MembreCsvService csv, CinService cins, CompteRepository comptes,
                                  GradeCorpsService gradeCorps, WorkflowService workflow, ImportLotRepository lots,
                                  ChercheurService chercheurs, DoctorantService doctorants,
                                  MasterienService masteriens, CadreEquivalentService cadres, AuditService audit) {
        this.csv = csv;
        this.cins = cins;
        this.comptes = comptes;
        this.gradeCorps = gradeCorps;
        this.workflow = workflow;
        this.lots = lots;
        this.chercheurs = chercheurs;
        this.doctorants = doctorants;
        this.masteriens = masteriens;
        this.cadres = cadres;
        this.audit = audit;
    }

    /** Tâche d'import en mémoire. */
    static final class TacheImport {
        final String id = "i" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        final int total;
        final Instant creeLe = Instant.now();
        volatile String statut = "EN_COURS";
        volatile int traitees;
        volatile CompteRendu compteRendu;
        volatile String message;

        TacheImport(int total) {
            this.total = total;
        }

        Tache dto() {
            int p = total == 0 ? 100 : Math.min(100, traitees * 100 / total);
            return new Tache(id, statut, statut.equals("EN_COURS") ? Math.min(p, 99) : 100, traitees, total, compteRendu, message);
        }
    }

    // ─── Vérification ──────────────────────────────────────────────────────

    public Verification verifier(String type, ImportRequest r, Compte acteur) {
        verifierType(type, r, acteur);
        return VerificationImport.verifier(r, referentiel());
    }

    VerificationImport.Referentiel referentiel() {
        return new VerificationImport.Referentiel() {
            public boolean cinExiste(String cin) { return cins.existe(cin); }
            public boolean emailExiste(String email) { return comptes.existsByEmail(email); }
            public Optional<String> chercheurInconnu(String v) {
                try {
                    csv.chercheur(v);
                    return Optional.empty();
                } catch (IllegalArgumentException e) {
                    return Optional.of(e.getMessage());
                }
            }
            public boolean etablissementConnu(String v) { return csv.etablissement(v).isPresent(); }
            public boolean axeConnu(String nom) { return csv.axe(nom).isPresent(); }
            public boolean gradeConnu(String grade) { return gradeCorps.corpsDe(grade) != null; }
        };
    }

    // ─── Import ────────────────────────────────────────────────────────────

    /** POST /api/import/{type} → identifiant de tâche ; import en arrière-plan. */
    public TacheCree lancer(String type, ImportRequest r, Compte acteur) {
        verifierType(type, r, acteur);
        int total = r.tableaux().stream().mapToInt(t -> t.lignes().size()).sum();
        ImportLot lot = new ImportLot();
        lot.setType(type);
        lot.setFichier(r.fichier());
        lot.setAuteurEmail(acteur.getEmail());
        lot.setDate(LocalDateTime.now());
        lot.setLignes(total);
        lot = lots.save(lot);
        TacheImport t = new TacheImport(total);
        purger();
        taches.put(t.id, t);
        // IP et navigateur de la requête, origine IMPORT pour tout ce que l'import journalise
        AuditService.Contexte ctx = audit.capturer();
        AuditService.Contexte contexte = (ctx == null ? new AuditService.Contexte(null, null, null, null) : ctx)
                .origine(OrigineAudit.IMPORT);
        self.executer(t, lot.getId(), r, acteur, contexte); // via le proxy Spring : @Async
        return new TacheCree(t.id);
    }

    @Async
    public void executer(TacheImport t, long lotId, ImportRequest r, Compte acteur, AuditService.Contexte contexte) {
        SecurityContext avant = SecurityContextHolder.getContext();
        SecurityContext ctx = SecurityContextHolder.createEmptyContext();
        ctx.setAuthentication(new UsernamePasswordAuthenticationToken(acteur, null, acteur.getAuthorities()));
        SecurityContextHolder.setContext(ctx); // creePar des fiches = l'auteur de l'import
        try {
            t.compteRendu = audit.avec(contexte, () -> importer(t, lotId, r, acteur));
            t.statut = "TERMINEE";
        } catch (RuntimeException e) {
            t.statut = "ECHEC";
            t.message = e.getMessage();
        } finally {
            SecurityContextHolder.setContext(avant);
        }
    }

    CompteRendu importer(TacheImport t, long lotId, ImportRequest r, Compte acteur) {
        ImportLot lot = lots.findById(lotId).orElseThrow();
        boolean directeur = acteur.getRole() == Role.ROLE_DIRECTEUR;
        Map<String, String> cinsVus = new HashMap<>(), emailsVus = new HashMap<>();
        VerificationImport.Referentiel ref = referentiel();
        List<Rejet> rejets = new ArrayList<>();
        List<MotDePasse> motsDePasse = new ArrayList<>();
        List<LigneIgnoree> ignorees = new ArrayList<>();
        int creees = 0;
        Map<String, int[]> parType = new LinkedHashMap<>(); // type → { lignes, créées, rejetées, écartées }
        String statutMin = directeur ? "VALIDE" : "SOUMIS";

        List<Tableau> ordre = new ArrayList<>(r.tableaux());
        ordre.sort(Comparator.comparingInt(x -> {
            int i = VerificationImport.TYPES.indexOf(x.type());
            return i < 0 ? 99 : i;
        }));
        for (Tableau tab : ordre) {
            int[] compte = parType.computeIfAbsent(tab.type(), k -> new int[4]);
            compte[0] += tab.lignes().size();
            for (LigneImport l : tab.lignes()) {
                t.traitees++;
                if (VerificationImport.ignoree(r, tab.type(), l.ligne())) {
                    ignorees.add(new LigneIgnoree(tab.type(), l.ligne()));
                    compte[3]++;
                    continue;
                }
                List<Probleme> p = VerificationImport.verifierLigne(tab.type(), l, false, ref, cinsVus, emailsVus);
                Optional<Probleme> err = p.stream().filter(x -> x.niveau().equals("ERREUR")).findFirst();
                if (err.isPresent()) {
                    rejets.add(new Rejet(tab.type(), l.ligne(), err.get().message()));
                    compte[2]++;
                    continue;
                }
                try {
                    MembreCsvService.Resultat res = csv.importerLigne(tab.type(),
                            CsvUtil.Ligne.de(l.ligne(), VerificationImport.versIheb(tab.type(), l.valeurs())));
                    if (res.doublon() != null) {
                        rejets.add(new Rejet(tab.type(), l.ligne(), res.doublon()));
                        compte[2]++;
                        continue;
                    }
                    creees++;
                    compte[1]++;
                    lot.getElements().add(new ImportLot.Element(tab.type(), res.id()));
                    if (res.motDePasseProvisoire() != null) {
                        motsDePasse.add(new MotDePasse(l.ligne(), l.valeurs().get("email"), res.motDePasseProvisoire()));
                    }
                    String atteint = statuer(tab.type(), res.id(), acteur, directeur);
                    if (rang(atteint) < rang(statutMin)) statutMin = atteint;
                } catch (RuntimeException e) {
                    rejets.add(new Rejet(tab.type(), l.ligne(), e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
                    compte[2]++;
                }
            }
        }
        lots.save(lot);
        for (Map.Entry<String, int[]> e : parType.entrySet()) {
            int[] c = e.getValue();
            audit.enregistrer(EvenementAudit.de(ActionAudit.IMPORT, TypeAudit.deCategorie(e.getKey()), null,
                            "Import de " + e.getKey() + " : " + c[1] + " créée(s), " + c[2] + " rejetée(s), " + c[3] + " écartée(s)")
                    .par(acteur).fichier(r.fichier(), c[0])
                    .apres(DonneesAudit.etat("importId", lot.getId(), "creees", c[1], "rejetees", c[2], "ecartees", c[3],
                            "mettreAJour", r.mettreAJour())));
        }
        OffsetDateTime limite = creees == 0 ? null : lot.getDate().plus(ANNULATION).atZone(ZoneId.systemDefault()).toOffsetDateTime();
        return new CompteRendu(lot.getId(), creees, 0, rejets.size(), rejets, statutMin, limite,
                motsDePasse, ignorees);
    }

    /** Soumission (et validation pour le directeur) de la fiche créée ; renvoie le statut atteint. */
    private String statuer(String categorie, Long id, Compte acteur, boolean directeur) {
        try {
            workflow.soumettre(categorie, id, acteur);
        } catch (RuntimeException e) {
            return "BROUILLON"; // champs incomplets ou campagne de l'année en préparation / clôturée
        }
        if (!directeur) return "SOUMIS";
        try {
            workflow.valider(categorie, id, acteur);
            return "VALIDE";
        } catch (RuntimeException e) {
            return "SOUMIS";
        }
    }

    private static int rang(String statut) {
        return switch (statut) {
            case "VALIDE" -> 2;
            case "SOUMIS" -> 1;
            default -> 0;
        };
    }

    /** GET /api/import/taches/{id} ; les mots de passe provisoires ne sont renvoyés qu'une fois. */
    public Tache tache(String id) {
        TacheImport t = taches.get(id);
        if (t == null) throw new ResourceNotFoundException("Tâche d'import introuvable : " + id);
        Tache dto = t.dto();
        CompteRendu c = t.compteRendu;
        if (c != null && !c.motsDePasse().isEmpty()) {
            t.compteRendu = new CompteRendu(c.importId(), c.creees(), c.misesAJour(), c.rejetees(), c.rejets(),
                    c.statutFiches(), c.annulableJusqua(), List.of(), c.ignorees());
        }
        return dto;
    }

    /** DELETE /api/import/{importId} : supprime les fiches créées, pendant 24 h, par l'auteur ou le directeur. */
    public void annuler(long importId, Compte acteur) {
        ImportLot lot = lots.findById(importId).orElseThrow(() -> new ResourceNotFoundException("import", importId));
        if (lot.getAnnuleLe() != null) throw new RegleRapportException("IMPORT_ANNULE", "Cet import a déjà été annulé.");
        if (lot.getDate().plus(ANNULATION).isBefore(LocalDateTime.now())) {
            throw new RegleRapportException("ANNULATION_EXPIREE", "Un import ne s'annule que dans les 24 heures.");
        }
        if (!acteur.getEmail().equalsIgnoreCase(lot.getAuteurEmail()) && acteur.getRole() != Role.ROLE_DIRECTEUR) {
            throw new AccessDeniedException("Seuls l'auteur de l'import et le directeur peuvent l'annuler.");
        }
        List<ImportLot.Element> l = new ArrayList<>(lot.getElements());
        Collections.reverse(l);
        List<String> echecs = new ArrayList<>();
        AuditService.Contexte ctx = audit.capturer();
        AuditService.Contexte contexte = (ctx == null ? new AuditService.Contexte(null, null, null, null) : ctx)
                .origine(OrigineAudit.IMPORT);
        audit.avec(contexte, () -> supprimerFiches(l, echecs));
        if (!echecs.isEmpty()) {
            throw new RegleRapportException("ANNULATION_PARTIELLE", echecs.size() + " fiche(s) n'ont pas pu être supprimées "
                    + "(utilisées ailleurs depuis l'import) : " + String.join(" ; ", echecs));
        }
        lot.setAnnuleLe(LocalDateTime.now());
        lots.save(lot);
        audit.enregistrer(EvenementAudit.de(ActionAudit.IMPORT, TypeAudit.deCategorie(lot.getType()), null,
                        "Annulation de l'import " + importId + " : " + l.size() + " fiche(s) supprimée(s)")
                .par(acteur).origine(OrigineAudit.IMPORT).fichier(lot.getFichier(), lot.getLignes())
                .motif("Annulation de l'import"));
    }

    private void supprimerFiches(List<ImportLot.Element> l, List<String> echecs) {
        for (ImportLot.Element e : l) {
            try {
                switch (e.getCategorie()) {
                    case "chercheurs" -> chercheurs.supprimerChercheur(e.getRefId());
                    case "doctorants" -> doctorants.supprimer(e.getRefId());
                    case "masteriens" -> masteriens.supprimer(e.getRefId());
                    case "cadres" -> cadres.supprimer(e.getRefId());
                    default -> { }
                }
            } catch (ResourceNotFoundException ignoree) {
                // fiche déjà supprimée à la main
            } catch (RuntimeException ex) {
                echecs.add(e.getCategorie() + " #" + e.getRefId() + " : " + ex.getMessage());
            }
        }
    }

    // ─── Modèle ────────────────────────────────────────────────────────────

    /** GET /api/import/{type}/modele : en-têtes de l'assistant et une ligne d'exemple (personnes et CIN fictifs). */
    public byte[] modele(String type) {
        List<String[]> champs = switch (type) {
            case "chercheurs" -> List.of(c("Prénom", "Sami"), c("Nom", "Ben Amor"), c("E-mail", "s.benamor@exemple.tn"),
                    c("CIN", "00000001"), c("Grade", "MA"), c("Établissement", "ISI, Université de Tunis El Manar"),
                    c("Axes de recherche", "Intelligence artificielle"), c("Bureau", "B-210"), c("ORCID", ""));
            case "doctorants" -> List.of(c("Prénom", "Meriem"), c("Nom", "Toumi"), c("E-mail", ""), c("CIN", "00000002"),
                    c("Sujet de thèse", "Apprentissage fédéré pour les données médicales"),
                    c("Directeur(s) de thèse", "Leila Trabelsi"), c("Co-encadrants", ""), c("Axe de recherche", ""),
                    c("Établissement d’inscription", "ISI, Université de Tunis El Manar"),
                    c("Date de première inscription", "15/10/2024"), c("Date de soutenance", ""), c("Mention", ""));
            case "masteriens" -> List.of(c("Prénom", "Rim"), c("Nom", "Ben Youssef"), c("E-mail", ""), c("CIN", "00000003"),
                    c("Sujet du mémoire", "Détection d’anomalies dans les journaux réseau"), c("Encadrant", "Mehdi Gharbi"),
                    c("Co-encadrants", ""), c("Axe de recherche", ""), c("Établissement", "ISI, Université de Tunis El Manar"),
                    c("Date d’inscription", "01/10/2025"), c("Promotion", "2025-2026"), c("Date de soutenance", ""));
            case "cadres" -> List.of(c("Prénom", "Hela"), c("Nom", "Sassi"), c("E-mail", ""), c("CIN", "00000004"),
                    c("Grade", "Ingénieur principal"), c("Établissement", "ISI, Université de Tunis El Manar"),
                    c("Axe de recherche", ""), c("Date de recrutement", "01/09/2022"));
            default -> throw typeNonPrisEnCharge(type);
        };
        return CsvUtil.ecrire(champs.stream().map(x -> x[0]).toList(), List.of(champs.stream().map(x -> x[1]).toList()));
    }

    private static String[] c(String libelle, String exemple) {
        return new String[]{libelle, exemple};
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    private static void verifierType(String type, ImportRequest r, Compte acteur) {
        if (acteur == null || acteur.getRole() == null || !acteur.getRole().estStaff()) {
            throw new AccessDeniedException("Import des membres réservé à l'administration et à la direction.");
        }
        if (!type.equals("rapport") && !VerificationImport.TYPES.contains(type)) throw typeNonPrisEnCharge(type);
        if (!type.equals("rapport") && r.tableaux().stream().anyMatch(t -> !t.type().equals(type))) {
            throw new IllegalArgumentException("Les tableaux doivent être du type « " + type + " ».");
        }
    }

    private static IllegalArgumentException typeNonPrisEnCharge(String type) {
        return new IllegalArgumentException(VerificationImport.NON_PRIS_EN_CHARGE.contains(type)
                ? "Import des " + type + " pas encore pris en charge par le serveur (types disponibles : chercheurs, "
                + "doctorants, masteriens, cadres, rapport)."
                : "Type d'import inconnu : " + type + ".");
    }

    private void purger() {
        Instant limite = Instant.now().minus(Duration.ofHours(6));
        taches.values().removeIf(t -> !t.statut.equals("EN_COURS") && t.creeLe.isBefore(limite));
    }
}
