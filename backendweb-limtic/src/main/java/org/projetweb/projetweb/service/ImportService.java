package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.EtablissementRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.AuditService;
import org.projetweb.projetweb.service.CadreEquivalentService;
import org.projetweb.projetweb.service.CinService;
import org.projetweb.projetweb.service.DoctorantService;
import org.projetweb.projetweb.service.MasterienService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Import de doctorants, mastériens et cadres (seuls ou dans un classeur « rapport »).
 * Les autres types (chercheurs, publications, événements, projets) ne sont pas pris en charge ici.
 */
@Service
@RequiredArgsConstructor
public class ImportService {

    private static final Set<String> PRIS_EN_CHARGE = Set.of("doctorants", "masteriens", "cadres");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Map<String, Map<String, Object>> TACHES = new ConcurrentHashMap<>();

    private final ChercheurRepository chercheurs;
    private final EtablissementRepository etablissements;
    private final CinService cinService;
    private final DoctorantService doctorantService;
    private final MasterienService masterienService;
    private final CadreEquivalentService cadreService;
    private final ImportPersistence persistence;
    private final AuditService audit;

    /** Une ligne analysée : problèmes et, s'il n'y a pas d'erreur, la requête prête à enregistrer. */
    private static final class Analyse {
        final String type;
        final int ligne;
        final List<Map<String, Object>> problemes = new ArrayList<>();
        Object requete;
        boolean erreur;
        String premiereErreur;

        Analyse(String type, int ligne) {
            this.type = type;
            this.ligne = ligne;
        }

        void probleme(String champ, String valeur, String niveau, String message) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("type", type);
            m.put("ligne", ligne);
            m.put("champ", champ);
            m.put("valeur", valeur == null ? "" : valeur);
            m.put("niveau", niveau);
            m.put("message", message);
            problemes.add(m);
            if ("ERREUR".equals(niveau)) {
                erreur = true;
                if (premiereErreur == null) premiereErreur = message;
            }
        }
    }

    // ═══ Vérification ══════════════════════════════════════════════════════

    @SuppressWarnings("unchecked")
    public Map<String, Object> verifier(String type, Map<String, Object> corps, Compte acteur) {
        exiger(acteur);
        List<String> feuilles = new ArrayList<>();
        List<Analyse> toutes = analyser(type, corps, feuilles);
        int pretes = 0, avert = 0, erreurs = 0;
        List<Map<String, Object>> problemes = new ArrayList<>();
        for (Analyse a : toutes) {
            problemes.addAll(a.problemes);
            if (a.erreur) erreurs++;
            else if (!a.problemes.isEmpty()) avert++;
            else pretes++;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("lignesLues", toutes.size());
        out.put("pretes", pretes);
        out.put("avertissements", avert);
        out.put("erreurs", erreurs);
        for (String f : feuilles) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("type", f);
            m.put("ligne", 0);
            m.put("champ", "feuille");
            m.put("valeur", f);
            m.put("niveau", "AVERTISSEMENT");
            m.put("message", "Feuille « " + f + " » ignorée : l'import de ce type n'est pas encore disponible.");
            problemes.add(m);
        }
        out.put("problemes", problemes);
        return out;
    }

    // ═══ Import ════════════════════════════════════════════════════════════

    @SuppressWarnings("unchecked")
    public Map<String, Object> importer(String type, Map<String, Object> corps, Compte acteur) {
        exiger(acteur);
        String fichier = String.valueOf(corps.getOrDefault("fichier", "import"));
        Set<String> ignorees = new HashSet<>();
        if (corps.get("lignesIgnorees") instanceof List<?> l) {
            for (Object o : l) {
                if (o instanceof Map<?, ?> m) ignorees.add(m.get("type") + "#" + m.get("ligne"));
            }
        }
        List<Analyse> toutes = analyser(type, corps, new ArrayList<>());
        boolean valider = AdminAccess.canValidateReport(acteur);
        String statut = valider ? "VALIDE" : "BROUILLON";
        ImportRecord rec = persistence.creerImport(fichier, type, acteur.getEmail(), statut);

        String id = "t-" + UUID.randomUUID().toString().substring(0, 8);
        int creees = 0;
        List<Map<String, Object>> rejets = new ArrayList<>();
        for (Analyse a : toutes) {
            if (ignorees.contains(a.type + "#" + a.ligne)) continue;
            if (a.erreur) {
                rejets.add(rejet(a.type, a.ligne, a.premiereErreur));
                continue;
            }
            try {
                Long ficheId;
                Class<? extends FormulaireBase> cls;
                if (a.requete instanceof DoctorantRequest r) {
                    ficheId = doctorantService.creer(r).id();
                    cls = Doctorant.class;
                } else if (a.requete instanceof MasterienRequest r) {
                    ficheId = masterienService.creer(r).id();
                    cls = Masterien.class;
                } else {
                    ficheId = cadreService.creer((CadreRequest) a.requete).id();
                    cls = CadreEquivalent.class;
                }
                persistence.marquer(cls, ficheId, rec.getId(), valider, acteur.getEmail());
                creees++;
            } catch (Exception e) {
                rejets.add(rejet(a.type, a.ligne, e.getMessage() == null ? "Ligne refusée." : e.getMessage()));
            }
        }
        persistence.terminer(rec.getId(), creees, rejets.size());
        audit.enregistrerComplet(acteur, "IMPORT", "IMPORT", rec.getId(),
                "Import " + type + " : " + creees + " créée(s), " + rejets.size() + " rejetée(s)", null,
                "IMPORT", fichier, toutes.size(), null, null, null);

        Map<String, Object> resume = new LinkedHashMap<>();
        resume.put("importId", rec.getId());
        resume.put("creees", creees);
        resume.put("misesAJour", 0);
        resume.put("rejetees", rejets.size());
        resume.put("rejets", rejets);
        resume.put("statutFiches", statut);
        resume.put("annulableJusqua", creees > 0
                ? OffsetDateTime.now(ZoneId.of("Africa/Tunis")).plusHours(24).toString() : null);

        Map<String, Object> tache = new LinkedHashMap<>();
        tache.put("id", id);
        tache.put("statut", "TERMINEE");
        tache.put("progression", 100);
        tache.put("traitees", toutes.size());
        tache.put("total", toutes.size());
        tache.put("compteRendu", resume);
        tache.put("message", null);
        TACHES.put(id, tache);
        return Map.of("tacheId", id);
    }

    public Map<String, Object> tache(String id) {
        Map<String, Object> t = TACHES.get(id);
        if (t == null) throw new org.projetweb.projetweb.exception.ResourceNotFoundException("Tâche", id);
        return t;
    }

    public void annuler(Long importId, Compte acteur) {
        exiger(acteur);
        ImportRecord r = persistence.trouver(importId);
        if (r == null) throw new org.projetweb.projetweb.exception.ResourceNotFoundException("Import", importId);
        if (r.isAnnule()) throw new IllegalArgumentException("Cet import est déjà annulé.");
        if (Duration.between(r.getCreeLe(), LocalDateTime.now()).toHours() >= 24) {
            throw new IllegalArgumentException("L'annulation n'est possible que pendant 24 heures.");
        }
        int n = persistence.annuler(importId);
        audit.enregistrerComplet(acteur, "SUPPRESSION", "IMPORT", importId,
                "Annulation de l'import " + importId + " : " + n + " fiche(s) supprimée(s)", null,
                "IMPORT", r.getFichier(), n, null, null, null);
    }

    // ═══ Analyse des lignes ════════════════════════════════════════════════

    @SuppressWarnings("unchecked")
    private List<Analyse> analyser(String type, Map<String, Object> corps, List<String> feuillesIgnorees) {
        if (!"rapport".equals(type) && !PRIS_EN_CHARGE.contains(type)) {
            throw new IllegalArgumentException("L'import de « " + type + " » n'est pas encore disponible : "
                    + "types pris en charge : doctorants, mastériens, cadres, ou un classeur du rapport.");
        }
        if (!(corps.get("tableaux") instanceof List<?> tableaux) || tableaux.isEmpty()) {
            throw new IllegalArgumentException("Aucune donnée à importer.");
        }
        Map<String, Chercheur> parNom = indexerChercheurs();
        Map<String, Integer> cinVus = new HashMap<>();
        List<Analyse> out = new ArrayList<>();
        for (Object t : tableaux) {
            if (!(t instanceof Map<?, ?> tab)) continue;
            String tt = String.valueOf(tab.get("type"));
            if (!PRIS_EN_CHARGE.contains(tt)) {
                if ("rapport".equals(type)) {
                    feuillesIgnorees.add(tt);
                    continue;
                }
                throw new IllegalArgumentException("Le tableau « " + tt + " » n'est pas pris en charge par l'import.");
            }
            if (!"rapport".equals(type) && !tt.equals(type)) {
                throw new IllegalArgumentException("Le fichier contient des données de type « " + tt + " », pas « " + type + " ».");
            }
            if (!(tab.get("lignes") instanceof List<?> lignes)) continue;
            for (Object lo : lignes) {
                if (!(lo instanceof Map<?, ?> l)) continue;
                int num = l.get("ligne") instanceof Number n ? n.intValue() : 0;
                Map<String, String> v = new LinkedHashMap<>();
                if (l.get("valeurs") instanceof Map<?, ?> vm) {
                    vm.forEach((k, x) -> v.put(String.valueOf(k), x == null ? "" : String.valueOf(x).trim()));
                }
                Analyse a = new Analyse(tt, num);
                switch (tt) {
                    case "doctorants" -> doctorant(a, v, parNom);
                    case "masteriens" -> masterien(a, v, parNom);
                    default -> cadre(a, v);
                }
                String cin = v.getOrDefault("cin", "").replaceAll("\\s", "");
                if (!cin.isEmpty()) {
                    Integer deja = cinVus.putIfAbsent(cin, num);
                    if (deja != null) a.probleme("cin", cin, "ERREUR", "Doublon dans le fichier : même CIN que la ligne " + deja + ".");
                }
                out.add(a);
            }
        }
        return out;
    }

    private void doctorant(Analyse a, Map<String, String> v, Map<String, Chercheur> parNom) {
        String[] np = identite(a, v);
        String cin = cin(a, v);
        String sujet = requis(a, v, "sujet", "Le sujet de thèse est obligatoire.");
        List<Long> directeurs = personnes(a, v, "directeurs", parNom, true, "Directeur");
        Long etab = etablissement(a, v);
        LocalDate ins = date(a, v, "dateInscription", true);
        LocalDate sout = date(a, v, "dateSoutenance", false);
        if (ins != null && sout != null && !sout.isAfter(ins)) {
            a.probleme("dateSoutenance", v.get("dateSoutenance"), "ERREUR", "La soutenance doit être postérieure à l'inscription.");
        }
        email(a, v);
        if (!a.erreur) {
            a.requete = new DoctorantRequest(np[1], np[0], cin, etab, sujet, directeurs, ins,
                    ins == null ? null : ins.getYear(), sout == null ? StatutDoctorant.EN_COURS : StatutDoctorant.SOUTENU,
                    sout, vide(v.get("mention")), null, null);
        }
    }

    private void masterien(Analyse a, Map<String, String> v, Map<String, Chercheur> parNom) {
        String[] np = identite(a, v);
        String cin = cin(a, v);
        String sujet = requis(a, v, "sujet", "Le sujet du mémoire est obligatoire.");
        List<Long> encadrants = personnes(a, v, "encadrant", parNom, true, "Encadrant");
        List<Long> co = personnes(a, v, "coEncadrants", parNom, false, "Co-encadrant");
        List<Long> tous = new ArrayList<>(encadrants);
        for (Long c : co) if (!tous.contains(c)) tous.add(c);
        Long etab = etablissement(a, v);
        LocalDate ins = date(a, v, "dateInscription", true);
        LocalDate sout = date(a, v, "dateSoutenance", false);
        if (ins != null && sout != null && !sout.isAfter(ins)) {
            a.probleme("dateSoutenance", v.get("dateSoutenance"), "ERREUR", "La soutenance doit être postérieure à l'inscription.");
        }
        email(a, v);
        if (!a.erreur) {
            a.requete = new MasterienRequest(np[1], np[0], cin, etab, sujet, tous, vide(v.get("promotion")),
                    ins == null ? null : ins.getYear(), sout == null ? StatutMasterien.EN_COURS : StatutMasterien.DIPLOME,
                    sout, null, null, null);
        }
    }

    private void cadre(Analyse a, Map<String, String> v) {
        String[] np = identite(a, v);
        String cin = cin(a, v);
        String grade = requis(a, v, "grade", "Le grade est obligatoire.");
        Long etab = etablissement(a, v);
        LocalDate entree = date(a, v, "dateRecrutement", true);
        email(a, v);
        if (!a.erreur) {
            a.requete = new CadreRequest(np[1], np[0], cin, etab, grade, entree, null, null);
        }
    }

    // ─── Contrôles unitaires ───────────────────────────────────────────────

    /** @return {prénom, nom} */
    private String[] identite(Analyse a, Map<String, String> v) {
        String prenom = v.getOrDefault("prenom", "");
        String nom = v.getOrDefault("nom", "");
        String complet = v.getOrDefault("nomComplet", "");
        if ((prenom.isBlank() || nom.isBlank()) && !complet.isBlank()) {
            String[] mots = complet.trim().split("\\s+", 2);
            if (prenom.isBlank()) prenom = mots[0];
            if (nom.isBlank()) nom = mots.length > 1 ? mots[1] : "";
        }
        if (nom.isBlank()) a.probleme("nom", "", "ERREUR", "Le nom est obligatoire.");
        if (prenom.isBlank()) a.probleme("prenom", "", "ERREUR", "Le prénom est obligatoire.");
        return new String[]{prenom.trim(), nom.trim()};
    }

    private String cin(Analyse a, Map<String, String> v) {
        String cin = v.getOrDefault("cin", "").replaceAll("\\s", "");
        if (cin.isEmpty()) {
            a.probleme("cin", "", "ERREUR", "Le CIN est obligatoire.");
        } else if (!cin.matches("\\d{8}")) {
            a.probleme("cin", cin, "ERREUR", "CIN invalide : 8 chiffres attendus.");
        } else if (cinService.existe(cin)) {
            a.probleme("cin", cin, "ERREUR", "Ce CIN est déjà utilisé par une fiche existante.");
        }
        return cin;
    }

    private void email(Analyse a, Map<String, String> v) {
        String e = v.getOrDefault("email", "");
        if (!e.isBlank() && !EMAIL.matcher(e).matches()) {
            a.probleme("email", e, "AVERTISSEMENT", "Adresse e-mail invalide : elle ne sera pas conservée.");
        }
    }

    private String requis(Analyse a, Map<String, String> v, String cle, String message) {
        String s = v.getOrDefault(cle, "");
        if (s.isBlank()) a.probleme(cle, "", "ERREUR", message);
        return s;
    }

    private LocalDate date(Analyse a, Map<String, String> v, String cle, boolean requis) {
        String s = v.getOrDefault(cle, "");
        if (s.isBlank()) {
            if (requis) a.probleme(cle, "", "ERREUR", "Date obligatoire (format AAAA-MM-JJ).");
            return null;
        }
        try {
            return LocalDate.parse(s);
        } catch (Exception e) {
            a.probleme(cle, s, "ERREUR", "Date invalide : « " + s + " » n'est pas une date réelle (AAAA-MM-JJ).");
            return null;
        }
    }

    private Long etablissement(Analyse a, Map<String, String> v) {
        String s = v.getOrDefault("etablissement", "");
        if (s.isBlank()) {
            a.probleme("etablissement", "", "AVERTISSEMENT", "Établissement non renseigné : la fiche sera créée sans établissement.");
            return null;
        }
        String court = s.contains(",") ? s.substring(0, s.indexOf(',')).trim() : s.trim();
        Optional<Etablissement> e = etablissements.findByNomIgnoreCase(s.trim());
        if (e.isEmpty()) e = etablissements.findByNomIgnoreCase(court);
        if (e.isEmpty()) {
            a.probleme("etablissement", s, "AVERTISSEMENT",
                    "Établissement introuvable : « " + s + " » n'est pas dans le référentiel, il sera laissé vide.");
            return null;
        }
        return e.get().getId();
    }

    private List<Long> personnes(Analyse a, Map<String, String> v, String cle, Map<String, Chercheur> parNom,
                                 boolean requis, String role) {
        String s = v.getOrDefault(cle, "");
        List<Long> ids = new ArrayList<>();
        if (s.isBlank()) {
            if (requis) a.probleme(cle, "", "ERREUR", role + " obligatoire.");
            return ids;
        }
        for (String nom : s.split("\\s*\\|\\s*|\\s*;\\s*")) {
            if (nom.isBlank()) continue;
            Chercheur c = parNom.get(normaliser(nom));
            if (c == null) {
                a.probleme(cle, nom, "ERREUR", role + " introuvable : vérifiez le nom, « " + nom
                        + " » ne correspond à aucun chercheur du laboratoire.");
            } else if (!ids.contains(c.getId())) {
                ids.add(c.getId());
            }
        }
        return ids;
    }

    private Map<String, Chercheur> indexerChercheurs() {
        Map<String, Chercheur> m = new HashMap<>();
        for (Chercheur c : chercheurs.findAll()) {
            Compte k = c.getCompte();
            if (k == null) continue;
            m.putIfAbsent(normaliser(k.getPrenom() + " " + k.getNom()), c);
            m.putIfAbsent(normaliser(k.getNom() + " " + k.getPrenom()), c);
        }
        return m;
    }

    private static String normaliser(String s) {
        String n = Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return n.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim();
    }

    private static String vide(String s) {
        return s == null || s.isBlank() ? null : s;
    }

    private static Map<String, Object> rejet(String type, int ligne, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", type);
        m.put("ligne", ligne);
        m.put("message", message);
        return m;
    }

    private static void exiger(Compte acteur) {
        if (!AdminAccess.canValidateReport(acteur)) {
            throw new AccessDeniedException("L'import est réservé à l'administration et à la direction.");
        }
    }
}
