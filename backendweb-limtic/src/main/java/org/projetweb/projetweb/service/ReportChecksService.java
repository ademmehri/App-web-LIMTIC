package org.projetweb.projetweb.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.repository.ControleIgnoreRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.AuditService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/** Contrôles de qualité des données du rapport (bloquants et avertissements). */
@Service
@RequiredArgsConstructor
@Transactional
public class ReportChecksService {

    private record Def(String code, String niveau, String section, String message) {
        String id() { return code + ":" + section; }
    }

    private record Elt(String libelle, String detail, String ligne) {}

    private static final List<Def> DEFS = List.of(
            new Def("CIN_INVALIDE", "AVERTISSEMENT", "F4", "CIN manquant ou invalide"),
            new Def("CIN_INVALIDE", "AVERTISSEMENT", "F5", "CIN manquant ou invalide"),
            new Def("CIN_INVALIDE", "AVERTISSEMENT", "F6", "CIN manquant ou invalide"),
            new Def("ETABLISSEMENT_MANQUANT", "AVERTISSEMENT", "F3", "Établissement manquant"),
            new Def("ETABLISSEMENT_MANQUANT", "AVERTISSEMENT", "F4", "Établissement manquant"),
            new Def("ETABLISSEMENT_MANQUANT", "AVERTISSEMENT", "F6", "Établissement manquant"),
            new Def("DOUBLON", "AVERTISSEMENT", "F4", "Ligne probablement en double"),
            new Def("DOUBLON", "AVERTISSEMENT", "F5", "Ligne probablement en double"),
            new Def("DOUBLON", "AVERTISSEMENT", "F6", "Ligne probablement en double"),
            new Def("DOI_MANQUANT", "AVERTISSEMENT", "F7", "DOI manquant"),
            new Def("DATES_INCOHERENTES", "BLOQUANT", "F4", "Soutenance antérieure à l’inscription"),
            new Def("DATES_INCOHERENTES", "BLOQUANT", "F16", "Date de fin antérieure au début"),
            new Def("DATES_INCOHERENTES", "BLOQUANT", "F17", "Date de fin antérieure au début"));

    @PersistenceContext
    private EntityManager em;

    private final ControleIgnoreRepository ignores;
    private final AuditService audit;

    // ─── Résultats ─────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> details(int annee) {
        Map<String, List<Elt>> trouves = analyser(annee);
        Map<String, ControleIgnore> ign = new HashMap<>();
        for (ControleIgnore i : ignores.findByAnnee(annee)) ign.put(i.getControleId(), i);

        List<Map<String, Object>> resultats = new ArrayList<>();
        for (Def d : DEFS) {
            List<Elt> elts = trouves.getOrDefault(d.id(), List.of());
            ControleIgnore i = ign.get(d.id());
            String etat = elts.isEmpty() ? "REUSSI" : (i != null && "AVERTISSEMENT".equals(d.niveau()) ? "IGNORE" : "ECHEC");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", d.id());
            m.put("code", d.code());
            m.put("niveau", d.niveau());
            m.put("section", d.section());
            m.put("etat", etat);
            m.put("message", elts.isEmpty() ? "" : elts.size() + " — " + d.message());
            List<Map<String, Object>> el = new ArrayList<>();
            for (Elt e : elts) {
                Map<String, Object> x = new LinkedHashMap<>();
                x.put("libelle", e.libelle());
                x.put("detail", e.detail());
                x.put("ligne", e.ligne());
                el.add(x);
            }
            m.put("elements", el);
            Map<String, Object> ig = null;
            if (i != null && !elts.isEmpty()) {
                ig = new LinkedHashMap<>();
                ig.put("motif", i.getMotif());
                ig.put("par", i.getPar() == null ? "" : i.getPar());
                ig.put("le", i.getLe().toString());
            }
            m.put("ignore", ig);
            resultats.add(m);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("annee", annee);
        out.put("executeLe", LocalDateTime.now().toString());
        out.put("resultats", resultats);
        return out;
    }

    /** Compteurs du tableau de bord : contrôles bloquants et avertissements (hors ignorés). */
    @Transactional(readOnly = true)
    public Map<String, Object> compter(int annee) {
        Map<String, List<Elt>> trouves = analyser(annee);
        Set<String> ign = new HashSet<>();
        for (ControleIgnore i : ignores.findByAnnee(annee)) ign.add(i.getControleId());
        int bloquants = 0, avertissements = 0;
        for (Def d : DEFS) {
            int n = trouves.getOrDefault(d.id(), List.of()).size();
            if (n == 0) continue;
            if ("BLOQUANT".equals(d.niveau())) bloquants += n;
            else if (!ign.contains(d.id())) avertissements += n;
        }
        return Map.of("bloquants", bloquants, "avertissements", avertissements);
    }

    public Map<String, Object> ignorer(int annee, String id, String motif, Compte acteur) {
        if (!AdminAccess.isAdminOrDirecteur(acteur)) {
            throw new AccessDeniedException("Réservé au super-administrateur et au directeur.");
        }
        Def def = DEFS.stream().filter(d -> d.id().equals(id)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Contrôle inconnu : " + id));
        if (motif == null || motif.isBlank()) {
            ignores.findByAnneeAndControleId(annee, id).ifPresent(ignores::delete);
            audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", null, "Avertissement rétabli : " + id + " (" + annee + ")", null);
        } else {
            if (!"AVERTISSEMENT".equals(def.niveau())) {
                throw new IllegalArgumentException("Un contrôle bloquant ne peut pas être ignoré.");
            }
            ControleIgnore i = ignores.findByAnneeAndControleId(annee, id).orElseGet(() -> {
                ControleIgnore n = new ControleIgnore();
                n.setAnnee(annee);
                n.setControleId(id);
                return n;
            });
            i.setMotif(motif.trim());
            i.setPar(acteur.getEmail());
            i.setLe(LocalDateTime.now());
            ignores.save(i);
            audit.enregistrer(acteur, "MODIFICATION", "RAPPORT", null, "Avertissement ignoré : " + id + " (" + annee + ")", motif);
        }
        return details(annee);
    }

    // ─── Analyse ───────────────────────────────────────────────────────────

    private Map<String, List<Elt>> analyser(int annee) {
        Map<String, List<Elt>> r = new HashMap<>();
        Set<String> vus = new HashSet<>();

        for (Chercheur c : charger(Chercheur.class)) {
            if (!annee(c, annee)) continue;
            if (c.getEtablissement() == null) {
                Compte k = c.getCompte();
                ajouter(r, "ETABLISSEMENT_MANQUANT:F3",
                        k == null ? "Chercheur #" + c.getId() : (v(k.getPrenom()) + " " + v(k.getNom())).trim(),
                        null, "chercheurs:" + c.getId());
            }
        }
        for (Doctorant d : charger(Doctorant.class)) {
            if (!annee(d, annee)) continue;
            String ligne = "doctorants:" + d.getId();
            if (!cinValide(d.getCin())) ajouter(r, "CIN_INVALIDE:F4", nom(d), "CIN absent ou différent de 8 chiffres", ligne);
            if (d.getEtablissement() == null) ajouter(r, "ETABLISSEMENT_MANQUANT:F4", nom(d), null, ligne);
            if (d.getDateInscription() != null && d.getDateSoutenance() != null
                    && d.getDateSoutenance().isBefore(d.getDateInscription())) {
                ajouter(r, "DATES_INCOHERENTES:F4", nom(d),
                        "Inscrit le " + d.getDateInscription() + ", soutenance le " + d.getDateSoutenance(), ligne);
            }
            doublons(r, vus, "DOUBLON:F4", "doctorants", d);
        }
        for (CadreEquivalent c : charger(CadreEquivalent.class)) {
            if (!annee(c, annee)) continue;
            String ligne = "cadres:" + c.getId();
            if (!cinValide(c.getCin())) ajouter(r, "CIN_INVALIDE:F5", nom(c), "CIN absent ou différent de 8 chiffres", ligne);
            doublons(r, vus, "DOUBLON:F5", "cadres", c);
        }
        for (Masterien m : charger(Masterien.class)) {
            if (!annee(m, annee)) continue;
            String ligne = "masteriens:" + m.getId();
            if (!cinValide(m.getCin())) ajouter(r, "CIN_INVALIDE:F6", nom(m), "CIN absent ou différent de 8 chiffres", ligne);
            if (m.getEtablissement() == null) ajouter(r, "ETABLISSEMENT_MANQUANT:F6", nom(m), null, ligne);
            doublons(r, vus, "DOUBLON:F6", "masteriens", m);
        }
        for (Publication p : charger(Publication.class)) {
            if (p.getAnneePublication() == annee && (p.getDoi() == null || p.getDoi().isBlank())) {
                ajouter(r, "DOI_MANQUANT:F7", v(p.getTitre()), null, "publications:" + p.getId());
            }
        }
        for (Convention c : charger(Convention.class)) {
            if (c.getDateDebut() != null && c.getDateFin() != null && c.getDateFin().isBefore(c.getDateDebut())) {
                ajouter(r, "DATES_INCOHERENTES:F16", v(c.getReference()) + " " + v(c.getPartenaire()),
                        "Du " + c.getDateDebut() + " au " + c.getDateFin(), "conventions:" + c.getId());
            }
        }
        for (Project p : charger(Project.class)) {
            if (p.getStartDate() != null && p.getEndDate() != null && p.getEndDate().isBefore(p.getStartDate())) {
                ajouter(r, "DATES_INCOHERENTES:F17", v(p.getTitle()),
                        "Du " + p.getStartDate() + " au " + p.getEndDate(), "projets:" + p.getId());
            }
        }
        return r;
    }

    /** Signale une personne dont le nom complet apparaît plusieurs fois (la 2e occurrence et suivantes). */
    private void doublons(Map<String, List<Elt>> r, Set<String> vus, String cle, String categorie, PersonneRapport p) {
        String k = cle + "|" + nom(p).toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        if (!vus.add(k) && !nom(p).isBlank()) {
            ajouter(r, cle, nom(p), "Même nom que celui d’une autre ligne", categorie + ":" + p.getId());
        }
    }

    private static void ajouter(Map<String, List<Elt>> r, String cle, String libelle, String detail, String ligne) {
        r.computeIfAbsent(cle, x -> new ArrayList<>()).add(new Elt(libelle, detail, ligne));
    }

    private static boolean annee(FormulaireBase f, int annee) {
        return f.getAnneeReference() == null || f.getAnneeReference() == annee;
    }

    private static boolean cinValide(String cin) {
        return cin != null && cin.trim().matches("\\d{8}");
    }

    private static String nom(PersonneRapport p) {
        return ((p.getPrenom() == null ? "" : p.getPrenom() + " ") + (p.getNom() == null ? "" : p.getNom())).trim();
    }

    private static String v(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private <T> List<T> charger(Class<T> cls) {
        return em.createQuery("select x from " + cls.getSimpleName() + " x", cls).getResultList();
    }
}
