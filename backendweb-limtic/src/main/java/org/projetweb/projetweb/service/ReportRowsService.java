package org.projetweb.projetweb.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.ModeratorModel.Convention;
import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.repository.CampagneRubriqueRepository;
import org.projetweb.projetweb.repository.RapportFormRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.projetweb.projetweb.service.GradeCorpsService;
import org.projetweb.projetweb.service.SiteSettingsService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** Lignes des rubriques avec les cellules du tableau du rapport, détail d'une ligne et aperçu des données. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportRowsService {

    private static final List<String> TABLEAUX = List.of(
            "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "F13", "F14", "F15", "F16", "F17");

    /** Catégories d'identifiants de lignes hors workflow. */
    private static final Map<String, String> AUTRES = Map.of(
            "publications", "F7", "evenements", "F15", "conventions", "F16", "projets", "F17");

    @PersistenceContext
    private EntityManager em;

    private final ReportService reportService;
    private final GradeCorpsService gradeCorpsService;
    private final SiteSettingsService siteSettings;
    private final RapportFormService formService;
    private final RapportFormRepository forms;
    private final CampagneRubriqueRepository rubriques;
    private final RapportLigneService ligneService;

    // ─── Lignes d'une rubrique ─────────────────────────────────────────────

    public List<Map<String, Object>> lignes(int annee, String code, boolean mine, Compte moi) {
        boolean voirTout = AdminAccess.canValidateReport(moi);
        boolean cin = AdminAccess.isAdminOrDirecteur(moi);
        List<Map<String, Object>> out = new ArrayList<>();
        Class<? extends FormulaireBase> cls = ReportService.CLASSES.get(code);
        if (cls != null) {
            for (FormulaireBase f : charger(cls)) {
                if (f.getAnneeReference() != null && f.getAnneeReference() != annee) continue;
                Map<String, Object> r = ligneRapport(code, f, annee, cin, moi);
                ajouter(out, r, mine || !voirTout);
            }
        } else {
            switch (code) {
                case "F7" -> {
                    for (Publication p : charger(Publication.class)) {
                        if (p.getAnneePublication() != annee) continue;
                        Map<String, Object> c = cellules();
                        c.put("auteurs", p.getCompte() == null ? null : (v(p.getCompte().getPrenom()) + " " + v(p.getCompte().getNom())).trim());
                        c.put("titre", p.getTitre());
                        c.put("revue", null);
                        c.put("annee", String.valueOf(p.getAnneePublication()));
                        c.put("indexation", null);
                        c.put("doi", p.getDoi());
                        String etat = switch (p.getStatut()) {
                            case PUBLIEE -> "VALIDE";
                            case EN_ATTENTE -> "SOUMIS";
                            default -> "REJETE";
                        };
                        ajouter(out, siteRow("publications:" + p.getId(), code, "Publication : " + v(p.getTitre()), c, etat,
                                p.getCompte() == null ? "" : v(p.getCompte().getEmail()), p.getDateCreation(),
                                "Publications", "/admin/publications", p.getId(), annee, moi), mine);
                    }
                }
                case "F15" -> {
                    for (Event e : charger(Event.class)) {
                        if (e.getType() == Event.EventType.SOUTENANCE || e.getStartDate() == null
                                || e.getStartDate().getYear() != annee) continue;
                        Map<String, Object> c = cellules();
                        c.put("intitule", e.getTitle());
                        c.put("type", v(e.getType()));
                        c.put("date", v(e.getStartDate().toLocalDate()));
                        c.put("lieu", e.getLocation());
                        ajouter(out, siteRow("evenements:" + e.getId(), code, "Événement : " + v(e.getTitle()), c, "VALIDE", "",
                                e.getCreatedAt(), "Événements", "/admin/evenements", e.getId(), annee, moi), mine);
                    }
                }
                case "F16" -> {
                    for (Convention k : charger(Convention.class)) {
                        if (!enVigueur(k.getDateDebut(), k.getDateFin(), annee)) continue;
                        Map<String, Object> c = cellules();
                        c.put("annee", k.getAnnee() == null ? null : String.valueOf(k.getAnnee()));
                        c.put("reference", k.getReference());
                        c.put("type", k.getType());
                        c.put("partenaire", k.getPartenaire());
                        c.put("pays", null);
                        c.put("objet", k.getObjet());
                        c.put("debut", v(k.getDateDebut()));
                        c.put("fin", v(k.getDateFin()));
                        c.put("fichier", k.getFichierPdfName());
                        ajouter(out, siteRow("conventions:" + k.getId(), code, "Convention : " + v(k.getReference()) + " " + v(k.getPartenaire()),
                                c, "VALIDE", "", k.getCreatedAt(), "Conventions", "/admin/conventions", k.getId(), annee, moi), mine);
                    }
                }
                case "F17" -> {
                    for (Project p : charger(Project.class)) {
                        if (!enVigueur(p.getStartDate(), p.getEndDate(), annee)) continue;
                        Map<String, Object> c = cellules();
                        c.put("intitule", p.getTitle());
                        c.put("acronyme", null);
                        c.put("coordinateur", p.getCoordinator());
                        c.put("financement", p.getFunder());
                        c.put("debut", v(p.getStartDate()));
                        c.put("fin", v(p.getEndDate()));
                        ajouter(out, siteRow("projets:" + p.getId(), code, "Projet : " + v(p.getTitle()), c, "VALIDE", "",
                                null, "Projets", "/admin/projets", p.getId(), annee, moi), mine);
                    }
                }
                case "F8", "F10", "F11" -> out.addAll(ligneService.rangees(annee, code, mine, moi));
                default -> { /* F9 : pas encore de données */ }
            }
        }
        return out;
    }

    private void ajouter(List<Map<String, Object>> out, Map<String, Object> r, boolean seulementMiennes) {
        if (seulementMiennes && !Boolean.TRUE.equals(r.get("mienne"))) return;
        out.add(r);
    }

    private Map<String, Object> ligneRapport(String code, FormulaireBase f, int annee, boolean cin, Compte moi) {
        Map<String, Object> base = reportService.ligne(code, f, moi);
        Map<String, Object> c = cellules();
        String etab = null, univ = null;
        if (f instanceof Chercheur ch) {
            Compte k = ch.getCompte();
            c.put("nom", k == null ? null : (v(k.getPrenom()) + " " + v(k.getNom())).trim());
            c.put("grade", ch.getGrade());
            var corps = gradeCorpsService.corpsDe(ch.getGrade());
            c.put("corps", corps == null ? null : corps.name());
            etab = ch.getEtablissement() == null ? null : ch.getEtablissement().getNom();
            univ = ch.getEtablissement() == null ? null : ch.getEtablissement().getUniversite();
        } else if (f instanceof Doctorant d) {
            c.put("nom", nom(d));
            c.put("cin", cin ? d.getCin() : null);
            etab = d.getEtablissement() == null ? null : d.getEtablissement().getNom();
            univ = d.getEtablissement() == null ? null : d.getEtablissement().getUniversite();
        } else if (f instanceof CadreEquivalent k) {
            c.put("nom", nom(k));
            c.put("cin", cin ? k.getCin() : null);
            c.put("grade", k.getGrade());
            c.put("recrutement", v(k.getDateEntree()));
            etab = k.getEtablissement() == null ? null : k.getEtablissement().getNom();
        } else if (f instanceof Masterien m) {
            c.put("nom", nom(m));
            c.put("cin", cin ? m.getCin() : null);
            c.put("encadrant", premierEncadrant(m.getEncadrants()));
            etab = m.getEtablissement() == null ? null : m.getEtablissement().getNom();
            univ = m.getEtablissement() == null ? null : m.getEtablissement().getUniversite();
        } else if (f instanceof Habilitation h) {
            Compte k = h.getTitulaire() == null ? null : h.getTitulaire().getCompte();
            c.put("chercheur", k == null ? null : (v(k.getPrenom()) + " " + v(k.getNom())).trim());
            c.put("type", h.getNature() == null ? null : h.getNature().name());
            c.put("date", h.getAnneeSoutenance() == null ? null : String.valueOf(h.getAnneeSoutenance()));
        } else if (f instanceof These t) {
            c.put("nom", t.getDoctorant() == null ? null : nom(t.getDoctorant()));
            c.put("sujet", t.getTitre());
            c.put("directeurs", premierEncadrant(t.getEncadrants()));
            c.put("soutenance", v(t.getDateSoutenance() != null ? t.getDateSoutenance() : t.getAnneeSoutenance()));
            etab = t.getDoctorant() == null || t.getDoctorant().getEtablissement() == null
                    ? null : t.getDoctorant().getEtablissement().getNom();
        } else if (f instanceof MasterSoutenu m) {
            c.put("nom", m.getEtudiant() == null ? null : nom(m.getEtudiant()));
            c.put("sujet", m.getSujet());
            c.put("encadrant", premierEncadrant(m.getEncadrants()));
            c.put("soutenance", v(m.getDateSoutenance() != null ? m.getDateSoutenance() : m.getAnneeSoutenance()));
            etab = m.getEtudiant() == null || m.getEtudiant().getEtablissement() == null
                    ? null : m.getEtudiant().getEtablissement().getNom();
        }
        if (!"F12".equals(code) || etab != null) c.putIfAbsent("etablissement", etab);
        if (univ != null) c.putIfAbsent("universite", univ);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", base.get("id"));
        m.put("code", code);
        m.put("intitule", base.get("intitule"));
        m.put("cellules", c);
        m.put("valeurs", null);
        m.put("etat", base.get("etat"));
        m.put("auteur", base.get("auteur"));
        m.put("creeLe", base.get("creeLe"));
        m.put("soumisLe", base.get("soumisLe"));
        m.put("validePar", base.get("validePar"));
        m.put("valideLe", base.get("valideLe"));
        m.put("motif", base.get("motif"));
        m.put("mienne", base.get("mienne"));
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("ecran", ecran(code));
        o.put("route", route(code));
        o.put("id", f.getId());
        m.put("origine", o);
        m.put("pieceJointe", null);
        m.put("annee", f.getAnneeReference() == null ? annee : f.getAnneeReference());
        return m;
    }

    private Map<String, Object> siteRow(String id, String code, String intitule, Map<String, Object> cellules, String etat,
                                        String auteur, LocalDateTime cree, String ecran, String route, Long origineId,
                                        int annee, Compte moi) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("code", code);
        m.put("intitule", intitule);
        m.put("cellules", cellules);
        m.put("valeurs", null);
        m.put("etat", etat);
        m.put("auteur", auteur);
        m.put("creeLe", cree == null ? "" : cree.toString());
        m.put("soumisLe", null);
        m.put("validePar", null);
        m.put("valideLe", null);
        m.put("motif", null);
        m.put("mienne", moi != null && moi.getEmail() != null && moi.getEmail().equalsIgnoreCase(auteur));
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("ecran", ecran);
        o.put("route", route);
        o.put("id", origineId);
        m.put("origine", o);
        m.put("pieceJointe", null);
        m.put("annee", annee);
        return m;
    }

    // ─── Détail d'une ligne ────────────────────────────────────────────────

    public Map<String, Object> detail(int annee, String id, Compte moi) {
        int sep = id.indexOf(':');
        if (sep < 0) throw new IllegalArgumentException("Identifiant de ligne invalide.");
        String categorie = id.substring(0, sep);
        String code = ReportService.CATEGORIES.entrySet().stream().filter(e -> e.getValue().equals(categorie))
                .map(Map.Entry::getKey).findFirst().orElse(AUTRES.get(categorie));
        if (code == null && RapportLigneService.CATEGORIE.equals(categorie)) {
            for (String c : RapportLigneService.CODES) {
                if (lignes(annee, c, false, moi).stream().anyMatch(r -> id.equals(r.get("id")))) {
                    code = c;
                    break;
                }
            }
        }
        if (code == null) throw new IllegalArgumentException("Catégorie inconnue : " + categorie);
        List<Map<String, Object>> toutes = lignes(annee, code, false, moi);
        Map<String, Object> row = toutes.stream().filter(r -> id.equals(r.get("id"))).findFirst()
                .orElseThrow(() -> new org.projetweb.projetweb.exception.ResourceNotFoundException("Ligne", id));
        String intitule = String.valueOf(row.get("intitule")).toLowerCase(Locale.ROOT);
        long memes = toutes.stream().filter(r -> String.valueOf(r.get("intitule")).toLowerCase(Locale.ROOT).equals(intitule)).count();

        List<Map<String, Object>> histo = new ArrayList<>();
        histo.add(evenement("CREE", row.get("creeLe"), row.get("auteur"), null));
        String etat = String.valueOf(row.get("etat"));
        if (row.get("soumisLe") != null) histo.add(evenement("SOUMIS", row.get("soumisLe"), row.get("auteur"), null));
        if (row.get("valideLe") != null) histo.add(evenement(etat.equals("VERROUILLE") ? "VERROUILLE" : "VALIDE", row.get("valideLe"), row.get("validePar"), null));
        if (etat.equals("REJETE")) histo.add(evenement("REJETE", row.get("creeLe"), "", row.get("motif")));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("row", row);
        out.put("historique", histo);
        out.put("doublon", memes > 1 ? "Une autre ligne de la rubrique porte le même intitulé." : null);
        return out;
    }

    private Map<String, Object> evenement(String etat, Object date, Object auteur, Object motif) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("etat", etat);
        m.put("date", date == null ? "" : date);
        m.put("auteur", auteur == null ? "" : auteur);
        m.put("motif", motif);
        return m;
    }

    // ─── Aperçu des données du document ────────────────────────────────────

    @SuppressWarnings("unchecked")
    public Map<String, Object> apercu(int annee, Compte moi) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("annee", annee);
        out.put("miseAJour", LocalDateTime.now().toString());

        SiteSettings s = siteSettings.getOrCreate();
        Map<String, Object> id = new LinkedHashMap<>();
        id.put("denomination", s.getNom());
        id.put("code", s.getCodeStructure());
        id.put("etablissement", s.getEtablissement());
        id.put("universite", s.getUniversite());
        id.put("chef", chef());
        id.put("telephone", s.getTelephone());
        id.put("email", s.getEmail());
        id.put("adresse", (v(s.getAdresse()) + " " + v(s.getCodePostal()) + " " + v(s.getVille())).trim());
        out.put("identite", id);

        RapportForm f2 = forms.findByAnneeAndCode(annee, "F2").orElse(null);
        if (f2 != null && (f2.getEtat() == StatutValidation.VALIDE || f2.getEtat() == StatutValidation.VERROUILLE)) {
            Map<String, String> c = formService.contenuResume(annee);
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("historique", c.getOrDefault("historique", ""));
            r.put("thematiques", c.getOrDefault("thematiques", ""));
            r.put("bilan", c.getOrDefault("bilan", ""));
            out.put("resume", r);
        } else {
            out.put("resume", null);
        }

        Map<String, Boolean> neant = new HashMap<>();
        for (CampagneRubrique r : rubriques.findByAnnee(annee)) neant.put(r.getCode(), r.isNeant());
        List<Map<String, Object>> sections = new ArrayList<>();
        for (String code : TABLEAUX) {
            List<Map<String, Object>> valides = new ArrayList<>();
            for (Map<String, Object> r : lignes(annee, code, false, moi)) {
                String e = String.valueOf(r.get("etat"));
                if (e.equals("VALIDE") || e.equals("VERROUILLE")) valides.add(r);
            }
            Map<String, Object> sec = new LinkedHashMap<>();
            sec.put("code", code);
            sec.put("neant", neant.getOrDefault(code, false));
            sec.put("lignes", valides);
            sections.add(sec);
        }
        out.put("sections", sections);

        RapportForm f18 = forms.findByAnneeAndCode(annee, "F18").orElse(null);
        boolean budgetValide = f18 != null && (f18.getEtat() == StatutValidation.VALIDE || f18.getEtat() == StatutValidation.VERROUILLE);
        out.put("budget", budgetValide ? formService.budget(annee).get("lignes") : List.of());

        out.put("recapitulatif", reportService.recapitulatif(annee, true).get("lignes"));
        return out;
    }

    private String chef() {
        for (Chercheur c : charger(Chercheur.class)) {
            if (Boolean.TRUE.equals(c.getDirecteur()) && c.getCompte() != null) {
                return (v(c.getCompte().getPrenom()) + " " + v(c.getCompte().getNom())).trim();
            }
        }
        return null;
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    private static Map<String, Object> cellules() {
        return new LinkedHashMap<>();
    }

    private static String premierEncadrant(List<Chercheur> l) {
        if (l == null || l.isEmpty()) return null;
        StringBuilder sb = new StringBuilder();
        for (Chercheur c : l) {
            if (c.getCompte() == null) continue;
            if (sb.length() > 0) sb.append(", ");
            sb.append((v(c.getCompte().getPrenom()) + " " + v(c.getCompte().getNom())).trim());
        }
        return sb.length() == 0 ? null : sb.toString();
    }

    private static String ecran(String code) {
        return switch (code) {
            case "F3" -> "Chercheurs";
            case "F4" -> "Doctorants";
            case "F5" -> "Cadres équivalents assistant";
            case "F6" -> "Mastériens";
            case "F12" -> "Habilitations";
            case "F13" -> "Thèses";
            default -> "Mastères soutenus";
        };
    }

    private static String route(String code) {
        return switch (code) {
            case "F3" -> "/admin/chercheurs";
            case "F4" -> "/admin/doctorants";
            case "F5" -> "/admin/cadres";
            case "F6" -> "/admin/masteriens";
            case "F12" -> "/admin/habilitations";
            case "F13" -> "/admin/theses";
            default -> "/admin/masters-soutenus";
        };
    }

    private static boolean enVigueur(LocalDate debut, LocalDate fin, int annee) {
        if (debut != null && debut.isAfter(LocalDate.of(annee, 12, 31))) return false;
        return fin == null || !fin.isBefore(LocalDate.of(annee, 1, 1));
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
