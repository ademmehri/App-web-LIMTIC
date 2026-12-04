package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.*;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.model.rapport.RapportGenere.Format;
import org.projetweb.projetweb.model.rapport.RapportVersion;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.projetweb.projetweb.repository.rapport.RapportVersionRepository;
import org.projetweb.projetweb.repository.rapport.TelechargementRapportRepository;
import org.projetweb.projetweb.service.rapport.CampagneService;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Génération du rapport : contrôles d'accès et de campagne, numéro de version, contenu figé (lignes validées),
 * lancement en arrière-plan, suivi, annulation, relance ; versions, PDF signé, archivage.
 * <ul>
 *   <li>version finale : campagne en revue ou clôturée et aucun contrôle bloquant (sinon 409) ;</li>
 *   <li>version avec CIN : directeur seulement (sinon 403) ; ces versions ne sont listées qu'au directeur.</li>
 * </ul>
 * Nom des fichiers : {@code LIMTIC_Rapport_activite_{année}_v{n}_{provisoire|final}[_avec_CIN].{ext}}.
 */
@Service
public class GenerationService {

    public static final long SIGNE_MAX = 20L * 1024 * 1024;
    private static final Duration DUREE_TACHE = Duration.ofHours(6);

    private final CampagneService campagnes;
    private final ConstructeurDocument constructeur;
    private final GenerationAsynchrone asynchrone;
    private final RapportVersionRepository versions;
    private final RapportGenereRepository fichiers;
    private final TelechargementRapportRepository telechargements;
    private final StockageRapports stockage;
    private final JournalRapport journal;
    private final TransactionTemplate transaction;
    private final Map<String, TacheGeneration> taches = new ConcurrentHashMap<>();

    public GenerationService(CampagneService campagnes, ConstructeurDocument constructeur, GenerationAsynchrone asynchrone,
                             RapportVersionRepository versions, RapportGenereRepository fichiers,
                             TelechargementRapportRepository telechargements, StockageRapports stockage,
                             JournalRapport journal, PlatformTransactionManager transactions) {
        this.campagnes = campagnes;
        this.constructeur = constructeur;
        this.asynchrone = asynchrone;
        this.versions = versions;
        this.fichiers = fichiers;
        this.telechargements = telechargements;
        this.stockage = stockage;
        this.journal = journal;
        this.transaction = new TransactionTemplate(transactions);
    }

    // ─── Génération ────────────────────────────────────────────────────────

    /** POST /api/report/{year}/generate → identifiant de tâche ; les fichiers sont produits en arrière-plan. */
    public TacheCree lancer(int annee, GenerationRequest r, Compte acteur) {
        List<Format> formats = formats(r.formats());
        if (r.withCin() && !directeur(acteur)) {
            throw new AccessDeniedException("Seul le directeur peut générer une version avec les CIN en clair.");
        }
        TacheGeneration t = transaction.execute(s -> {
            CampagneService.Etat e = campagnes.etat(annee, acteur);
            if (r.finale()) {
                EtapeCampagne etape = e.campagne().getEtape();
                if (etape != EtapeCampagne.REVUE && etape != EtapeCampagne.CLOTUREE) {
                    throw new RegleRapportException("VERSION_FINALE_REFUSEE",
                            "Version finale : la campagne doit être en revue ou clôturée (étape actuelle : " + etape + ").");
                }
                if (e.bloquants() > 0) {
                    throw new RegleRapportException("VERSION_FINALE_REFUSEE", "Version finale impossible : "
                            + e.bloquants() + " contrôle(s) bloquant(s) à corriger.");
                }
            }
            DonneesDocument d = constructeur.construire(annee, r.finale(), r.withCin(), acteur);
            RapportVersion v = new RapportVersion();
            v.setAnnee(annee);
            v.setNumero(versions.dernierNumero(annee) + 1);
            v.setNature(r.finale() ? RapportVersion.Nature.FINALE : RapportVersion.Nature.PROVISOIRE);
            v.setAvecCin(r.withCin());
            v.setDate(LocalDateTime.now());
            v.setAuteur(JournalRapport.nomAffiche(acteur));
            v.setAuteurEmail(acteur == null ? null : acteur.getEmail());
            v = versions.save(v);
            return new TacheGeneration(annee, v.getId(), v.getAuteurEmail(), d, nomBase(d, v), formats);
        });
        purger();
        taches.put(t.id(), t);
        journal.enregistrer("GENERATION", annee, "v" + t.dto().versionId() + " " + formats + (r.withCin() ? " avec CIN" : ""),
                acteur, null, false);
        asynchrone.executer(t, formats); // après la validation de la transaction : la version existe en base
        return new TacheCree(t.id());
    }

    public Tache tache(String id, Compte acteur) {
        return accessible(id, acteur).dto();
    }

    /** DELETE /api/report/tasks/{id} : arrêt entre deux fichiers, rien n'est conservé. */
    public Tache annuler(String id, Compte acteur) {
        TacheGeneration t = accessible(id, acteur);
        if (t.etat.equals("EN_COURS")) {
            t.annulee = true;
            journal.enregistrer("GENERATION_ANNULEE", t.annee, t.id, acteur, null, false);
        }
        return t.dto();
    }

    /** POST /api/report/tasks/{id}/files/{format}/retry : relance d'un fichier en échec. */
    public Tache relancer(String id, String format, Compte acteur) {
        TacheGeneration t = accessible(id, acteur);
        Format f = formats(List.of(format)).get(0);
        TacheGeneration.Fichier etat = t.fichiers.get(f);
        if (etat == null || !etat.etat.equals("ECHEC")) {
            throw new RegleRapportException("RELANCE_IMPOSSIBLE", "Seul un fichier en échec peut être relancé.");
        }
        etat.etat = "EN_ATTENTE";
        etat.progression = 0;
        t.etat = "EN_COURS";
        asynchrone.executer(t, List.of(f));
        return t.dto();
    }

    // ─── Versions ──────────────────────────────────────────────────────────

    public List<VersionDetail> versionsDetail(int annee, Compte moi) {
        return transaction.execute(s -> versionsVisibles(annee, moi).stream().map(v -> detail(v, moi)).toList());
    }

    public List<Version> versions(int annee, Compte moi) {
        return transaction.execute(s -> versionsVisibles(annee, moi).stream().map(v -> {
            List<RapportGenere> l = fichiers.findByVersionIdOrderByIdAsc(v.getId()).stream().filter(f -> !f.isSigne()).toList();
            boolean enCours = taches.values().stream().anyMatch(t -> t.versionId == v.getId() && t.etat.equals("EN_COURS"));
            String etat = enCours ? "EN_COURS" : l.isEmpty() ? "ECHEC" : "PRETE";
            long n = l.stream().mapToLong(f -> telechargements.countByFichierId(f.getId())).sum();
            return new Version(v.getId(), "Rapport d’activité " + v.getAnnee() + " (v" + v.getNumero() + ", "
                    + (v.getNature() == RapportVersion.Nature.FINALE ? "finale" : "provisoire") + (v.isAvecCin() ? ", avec CIN" : "") + ")",
                    v.getNature().name(), l.stream().map(f -> f.getFormat().name()).toList(), v.getDate(), v.getAuteur(), etat, n);
        }).toList());
    }

    /** POST /api/report/versions/{id}/signed : PDF signé (20 Mo au plus) sur une version finale. */
    public VersionDetail deposerSigne(long versionId, MultipartFile fichier, Compte acteur) {
        RapportVersion v = version(versionId, acteur);
        if (v.getNature() != RapportVersion.Nature.FINALE) {
            throw new RegleRapportException("VERSION_NON_FINALE", "Le PDF signé se dépose sur une version finale.");
        }
        if (fichier == null || fichier.isEmpty()) throw new IllegalArgumentException("Fichier manquant.");
        if (fichier.getSize() > SIGNE_MAX) throw new IllegalArgumentException("PDF de 20 Mo au plus.");
        byte[] contenu;
        try {
            contenu = fichier.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        if (contenu.length < 5 || !new String(contenu, 0, 5).equals("%PDF-")) {
            throw new IllegalArgumentException("Seul un fichier PDF est accepté.");
        }
        transaction.executeWithoutResult(s -> {
            fichiers.findByVersionIdOrderByIdAsc(v.getId()).stream().filter(RapportGenere::isSigne).forEach(stockage::supprimer);
            String nom = "LIMTIC_Rapport_activite_" + v.getAnnee() + "_v" + v.getNumero() + "_final_signe_"
                    + System.currentTimeMillis() + ".pdf";
            stockage.enregistrer(v, Format.PDF, nom, contenu, true, null);
        });
        journal.enregistrer("VERSION_SIGNEE", v.getAnnee(), "v" + v.getNumero(), acteur, null, false);
        return transaction.execute(s -> detail(v, acteur));
    }

    public VersionDetail retirerSigne(long versionId, Compte acteur) {
        RapportVersion v = version(versionId, acteur);
        transaction.executeWithoutResult(s -> fichiers.findByVersionIdOrderByIdAsc(v.getId()).stream()
                .filter(RapportGenere::isSigne).forEach(stockage::supprimer));
        journal.enregistrer("VERSION_SIGNEE_RETIREE", v.getAnnee(), "v" + v.getNumero(), acteur, null, false);
        return transaction.execute(s -> detail(v, acteur));
    }

    /** PATCH /api/report/versions/{id}/archive : refusé pour une version finale (conservée telle quelle). */
    public VersionDetail archiver(long versionId, Compte acteur) {
        RapportVersion v = version(versionId, acteur);
        if (v.getNature() == RapportVersion.Nature.FINALE) {
            throw new RegleRapportException("VERSION_FINALE", "Une version finale ne s'archive pas.");
        }
        v.setArchivee(!v.isArchivee());
        versions.save(v);
        journal.enregistrer(v.isArchivee() ? "ARCHIVAGE" : "DESARCHIVAGE", v.getAnnee(), "v" + v.getNumero(), acteur, null, false);
        return transaction.execute(s -> detail(v, acteur));
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    static List<Format> formats(List<String> demandes) {
        if (demandes == null || demandes.isEmpty()) throw new IllegalArgumentException("Choisissez au moins un format.");
        Set<Format> l = new TreeSet<>();
        for (String s : demandes) {
            try {
                l.add(Format.valueOf(s.trim().toUpperCase(Locale.ROOT)));
            } catch (IllegalArgumentException | NullPointerException e) {
                throw new IllegalArgumentException("Format inconnu : " + s + " (attendus : DOCX, PDF, XLSX, ZIP).");
            }
        }
        return List.copyOf(l); // ordre de l'énumération : DOCX, PDF, XLSX, ZIP
    }

    static String nomBase(DonneesDocument d, RapportVersion v) {
        return "LIMTIC_Rapport_activite_" + v.getAnnee() + "_v" + v.getNumero() + "_"
                + (v.getNature() == RapportVersion.Nature.FINALE ? "final" : "provisoire") + (v.isAvecCin() ? "_avec_CIN" : "");
    }

    public static boolean directeur(Compte c) {
        return c != null && c.getRole() == Role.ROLE_DIRECTEUR;
    }

    private List<RapportVersion> versionsVisibles(int annee, Compte moi) {
        return versions.findByAnneeOrderByNumeroDesc(annee).stream().filter(v -> !v.isAvecCin() || directeur(moi)).toList();
    }

    private RapportVersion version(long id, Compte moi) {
        RapportVersion v = versions.findById(id).orElseThrow(() -> new ResourceNotFoundException("version", id));
        if (v.isAvecCin() && !directeur(moi)) throw new AccessDeniedException("Version avec CIN : directeur seulement.");
        return v;
    }

    VersionDetail detail(RapportVersion v, Compte moi) {
        List<RapportGenere> l = fichiers.findByVersionIdOrderByIdAsc(v.getId());
        Fichier signe = l.stream().filter(RapportGenere::isSigne).findFirst().map(f -> fichier(f, moi)).orElse(null);
        return new VersionDetail(v.getId(), v.getNumero(), v.getAnnee(), v.getNature().name(), v.isAvecCin(), v.getDate(),
                v.getAuteur(), l.stream().filter(f -> !f.isSigne()).map(f -> fichier(f, moi)).toList(), signe, v.isArchivee());
    }

    Fichier fichier(RapportGenere f, Compte moi) {
        return new Fichier(f.getId(), f.getVersion().getId(), f.getFormat().name(), f.getNom(), f.getTaille(), f.getSha256(),
                telechargements.countByFichierId(f.getId()),
                moi != null && telechargements.existsByFichierIdAndParEmailIgnoreCase(f.getId(), moi.getEmail()), f.getMoteur());
    }

    private TacheGeneration accessible(String id, Compte acteur) {
        TacheGeneration t = taches.get(id);
        if (t == null) throw new ResourceNotFoundException("Tâche de génération introuvable : " + id);
        if (t.donnees.avecCin() && !directeur(acteur)) throw new AccessDeniedException("Tâche réservée au directeur.");
        return t;
    }

    /** Tâches terminées depuis plus de 6 heures retirées de la mémoire (les fichiers restent en base). */
    private void purger() {
        Instant limite = Instant.now().minus(DUREE_TACHE);
        taches.values().removeIf(t -> !t.etat.equals("EN_COURS") && t.creeLe.isBefore(limite));
    }

    /** Pour les tests : tâche en mémoire. */
    TacheGeneration tacheInterne(String id) {
        return taches.get(id);
    }
}
