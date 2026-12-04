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
import org.projetweb.projetweb.service.GradeCorpsService;
import org.projetweb.projetweb.service.SiteSettingsService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

/** Rassemble les données validées du rapport, telles que les documents les lisent. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportDataService {

    public record Section(String code, String titre, boolean neant, String texte,
                          List<String> colonnes, List<List<String>> lignes) {}

    public record Donnees(int annee, boolean finale, Map<String, String> identite,
                          List<Section> sections, List<List<String>> recapitulatif) {}

    public static final Map<String, String> TITRES = new LinkedHashMap<>();
    static {
        TITRES.put("F1", "Identité de la structure");
        TITRES.put("F2", "Résumé");
        TITRES.put("F3", "Enseignants-chercheurs");
        TITRES.put("F4", "Doctorants");
        TITRES.put("F5", "Cadres équivalents assistant");
        TITRES.put("F6", "Étudiants en mastère");
        TITRES.put("F7", "Publications impactées et indexées");
        TITRES.put("F8", "Ouvrages");
        TITRES.put("F9", "Chapitres d’ouvrage");
        TITRES.put("F10", "Brevets");
        TITRES.put("F11", "Obtentions végétales");
        TITRES.put("F12", "Habilitations");
        TITRES.put("F13", "Thèses soutenues");
        TITRES.put("F14", "Mastères soutenus");
        TITRES.put("F15", "Séminaires et journées organisés");
        TITRES.put("F16", "Conventions");
        TITRES.put("F17", "Projets");
        TITRES.put("F18", "Budget");
    }

    private static final Map<String, String> LIBELLES_RECAP = new LinkedHashMap<>();
    static {
        LIBELLES_RECAP.put("I-1", "Corps A");
        LIBELLES_RECAP.put("I-2", "Corps B");
        LIBELLES_RECAP.put("I-3", "Doctorants");
        LIBELLES_RECAP.put("I-4", "Étudiants en mastère");
        LIBELLES_RECAP.put("I-5", "Cadres équivalents assistant");
        LIBELLES_RECAP.put("II-1", "Publications impactées");
        LIBELLES_RECAP.put("II-2", "Ouvrages");
        LIBELLES_RECAP.put("II-3", "Chapitres d’ouvrage");
        LIBELLES_RECAP.put("II-4", "Brevets");
        LIBELLES_RECAP.put("II-5", "Obtentions végétales");
        LIBELLES_RECAP.put("II-6", "Habilitations universitaires");
        LIBELLES_RECAP.put("II-7", "Thèses soutenues");
        LIBELLES_RECAP.put("II-8", "Mastères soutenus");
        LIBELLES_RECAP.put("III-1", "Séminaires et journées organisés");
        LIBELLES_RECAP.put("III-2", "Conventions");
        LIBELLES_RECAP.put("III-3", "Projets de recherche");
    }

    @PersistenceContext
    private EntityManager em;

    private final SiteSettingsService siteSettings;
    private final GradeCorpsService gradeCorpsService;
    private final RapportFormService formService;
    private final RapportFormRepository forms;
    private final ReportService reportService;
    private final CampagneRubriqueRepository rubriques;
    private final RapportLigneService ligneService;

    public Donnees construire(int annee, boolean finale, boolean avecCin) {
        Map<String, Boolean> neant = new HashMap<>();
        for (CampagneRubrique r : rubriques.findByAnnee(annee)) neant.put(r.getCode(), r.isNeant());

        List<Section> sections = new ArrayList<>();
        for (Map.Entry<String, String> e : TITRES.entrySet()) {
            String code = e.getKey();
            Section s = switch (code) {
                case "F1" -> null; // l'identité est présentée en tête du document
                case "F2" -> resume(annee, finale);
                case "F18" -> budget(annee, finale);
                default -> tableau(code, e.getValue(), annee, avecCin, neant.getOrDefault(code, false));
            };
            if (s != null) sections.add(s);
        }
        return new Donnees(annee, finale, identite(), sections, recap(annee));
    }

    // ─── Identité (F1) ─────────────────────────────────────────────────────

    private Map<String, String> identite() {
        SiteSettings s = siteSettings.getOrCreate();
        Map<String, String> m = new LinkedHashMap<>();
        m.put("Nom du laboratoire", v(s.getNom()));
        m.put("Acronyme", v(s.getAcronyme()));
        m.put("Code de la structure", v(s.getCodeStructure()));
        m.put("Établissement", v(s.getEtablissement()));
        m.put("Université", v(s.getUniversite()));
        m.put("Adresse", String.join(" ", List.of(v(s.getAdresse()), v(s.getCodePostal()), v(s.getVille()))).trim());
        m.put("Téléphone", v(s.getTelephone()));
        m.put("E-mail", v(s.getEmail()));
        return m;
    }

    // ─── F2 et F18 ─────────────────────────────────────────────────────────

    private Section resume(int annee, boolean finale) {
        RapportForm f = forms.findByAnneeAndCode(annee, "F2").orElse(null);
        if (!utilisable(f, finale)) {
            return new Section("F2", TITRES.get("F2"), false, null, List.of(), List.of());
        }
        Map<String, String> c = formService.contenuResume(annee);
        String texte = "Historique\n" + c.getOrDefault("historique", "")
                + "\n\nThématiques de recherche\n" + c.getOrDefault("thematiques", "")
                + "\n\nBilan de l’année\n" + c.getOrDefault("bilan", "");
        return new Section("F2", TITRES.get("F2"), false, texte, List.of(), List.of());
    }

    @SuppressWarnings("unchecked")
    private Section budget(int annee, boolean finale) {
        RapportForm f = forms.findByAnneeAndCode(annee, "F18").orElse(null);
        List<List<String>> lignes = new ArrayList<>();
        if (utilisable(f, finale)) {
            Object brut = formService.budget(annee).get("lignes");
            for (Object o : (List<Object>) brut) {
                Map<String, Object> l = (Map<String, Object>) o;
                lignes.add(List.of(v(l.get("rubrique")), montant(l.get("alloue")), montant(l.get("engage"))));
            }
        }
        return new Section("F18", TITRES.get("F18"), false, null,
                List.of("Rubrique", "Alloué (TND)", "Engagé (TND)"), lignes);
    }

    /** Version finale : seulement du validé ; provisoire : tout ce qui est saisi. */
    private static boolean utilisable(RapportForm f, boolean finale) {
        if (f == null) return false;
        boolean valide = f.getEtat() == StatutValidation.VALIDE || f.getEtat() == StatutValidation.VERROUILLE;
        return valide || !finale;
    }

    // ─── Rubriques à tableau ───────────────────────────────────────────────

    private Section tableau(String code, String titre, int annee, boolean avecCin, boolean neant) {
        List<String> col = new ArrayList<>();
        List<List<String>> l = new ArrayList<>();
        switch (code) {
            case "F3" -> {
                col = List.of("Nom", "Grade", "Corps", "Établissement", "Spécialité");
                for (Chercheur c : charger(Chercheur.class)) {
                    if (!retenu(c, annee) || c.getStatut() == null || !"ACTIF".equals(c.getStatut().name())) continue;
                    Compte k = c.getCompte();
                    String nom = k == null ? "" : (v(k.getPrenom()) + " " + v(k.getNom())).trim();
                    var corps = gradeCorpsService.corpsDe(c.getGrade());
                    l.add(List.of(nom, v(c.getGrade()), corps == null ? "" : corps.name(),
                            c.getEtablissement() == null ? "" : v(c.getEtablissement().getNom()), v(c.getSpecialite())));
                }
            }
            case "F4" -> {
                col = colonnes(avecCin, "Nom", "Sujet de thèse", "Inscription", "Établissement", "Statut");
                for (Doctorant d : charger(Doctorant.class)) {
                    if (!retenu(d, annee)) continue;
                    l.add(ligneAvecCin(avecCin, d, nom(d), v(d.getSujetThese()), v(d.getDateInscription()),
                            d.getEtablissement() == null ? "" : v(d.getEtablissement().getNom()),
                            d.getStatut() == null ? "" : d.getStatut().name()));
                }
            }
            case "F5" -> {
                col = colonnes(avecCin, "Nom", "Grade", "Entrée", "Sortie");
                for (CadreEquivalent c : charger(CadreEquivalent.class)) {
                    if (!retenu(c, annee)) continue;
                    l.add(ligneAvecCin(avecCin, c, nom(c), v(c.getGrade()), v(c.getDateEntree()), v(c.getDateSortie())));
                }
            }
            case "F6" -> {
                col = colonnes(avecCin, "Nom", "Sujet de mémoire", "Promotion", "Statut");
                for (Masterien m : charger(Masterien.class)) {
                    if (!retenu(m, annee)) continue;
                    l.add(ligneAvecCin(avecCin, m, nom(m), v(m.getSujetMemoire()), v(m.getPromotion()),
                            m.getStatut() == null ? "" : m.getStatut().name()));
                }
            }
            case "F7" -> {
                col = List.of("Titre", "DOI", "Année");
                for (Publication p : charger(Publication.class)) {
                    if (p.getAnneePublication() == annee && p.getStatut() == Publication.StatutPublication.PUBLIEE) {
                        l.add(List.of(v(p.getTitre()), v(p.getDoi()), String.valueOf(p.getAnneePublication())));
                    }
                }
            }
            case "F12" -> {
                col = List.of("Titre", "Titulaire", "Année");
                for (Habilitation h : charger(Habilitation.class)) {
                    if (!retenu(h, annee)) continue;
                    Compte k = h.getTitulaire() == null ? null : h.getTitulaire().getCompte();
                    l.add(List.of(v(h.getTitre()), k == null ? "" : (v(k.getPrenom()) + " " + v(k.getNom())).trim(),
                            v(h.getAnneeSoutenance())));
                }
            }
            case "F13" -> {
                col = List.of("Titre", "Doctorant", "Année", "Mention");
                for (These t : charger(These.class)) {
                    if (!retenu(t, annee)) continue;
                    l.add(List.of(v(t.getTitre()), t.getDoctorant() == null ? "" : nom(t.getDoctorant()),
                            v(t.getAnneeSoutenance()), v(t.getMention())));
                }
            }
            case "F14" -> {
                col = List.of("Sujet", "Étudiant", "Année", "Mention");
                for (MasterSoutenu m : charger(MasterSoutenu.class)) {
                    if (!retenu(m, annee)) continue;
                    l.add(List.of(v(m.getSujet()), m.getEtudiant() == null ? "" : nom(m.getEtudiant()),
                            v(m.getAnneeSoutenance()), v(m.getMention())));
                }
            }
            case "F15" -> {
                col = List.of("Titre", "Type", "Date", "Lieu");
                for (Event e : charger(Event.class)) {
                    if (e.getType() != Event.EventType.SOUTENANCE && e.getStartDate() != null
                            && e.getStartDate().getYear() == annee) {
                        l.add(List.of(v(e.getTitle()), v(e.getType()), v(e.getStartDate().toLocalDate()), v(e.getLocation())));
                    }
                }
            }
            case "F16" -> {
                col = List.of("Référence", "Partenaire", "Objet", "Début", "Fin");
                for (Convention c : charger(Convention.class)) {
                    if (enVigueur(c.getDateDebut(), c.getDateFin(), annee)) {
                        l.add(List.of(v(c.getReference()), v(c.getPartenaire()), v(c.getObjet()),
                                v(c.getDateDebut()), v(c.getDateFin())));
                    }
                }
            }
            case "F17" -> {
                col = List.of("Titre", "Coordinateur", "Financeur", "Début", "Fin");
                for (Project p : charger(Project.class)) {
                    if (enVigueur(p.getStartDate(), p.getEndDate(), annee)) {
                        l.add(List.of(v(p.getTitle()), v(p.getCoordinator()), v(p.getFunder()),
                                v(p.getStartDate()), v(p.getEndDate())));
                    }
                }
            }
            case "F8", "F10", "F11" -> {
                String[][] defs = switch (code) {
                    case "F8" -> new String[][]{{"titre", "Titre"}, {"auteurs", "Auteurs"}, {"editeur", "Éditeur"},
                            {"edition", "Édition"}, {"annee", "Année"}, {"isbn", "ISBN"}};
                    case "F10" -> new String[][]{{"titre", "Titre"}, {"inventeurs", "Inventeurs"}, {"numero", "Numéro de dépôt"},
                            {"date", "Date"}, {"office", "Office"}, {"statut", "Statut"}};
                    default -> new String[][]{{"denomination", "Dénomination"}, {"espece", "Espèce"},
                            {"obtenteurs", "Obtenteurs"}, {"numero", "Numéro"}, {"date", "Date"}};
                };
                col = Arrays.stream(defs).map(d -> d[1]).toList();
                for (Map<String, String> val : ligneService.valides(annee, code)) {
                    l.add(Arrays.stream(defs).map(d -> val.getOrDefault(d[0], "")).toList());
                }
            }
            default -> col = List.of(); // F9 : pas encore de données
        }
        return new Section(code, titre, neant, null, col, l);
    }

    private List<List<String>> recap(int annee) {
        Map<String, Object> r = reportService.recapitulatif(annee, true);
        List<List<String>> out = new ArrayList<>();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> lignes = (List<Map<String, Object>>) r.get("lignes");
        for (Map<String, Object> m : lignes) {
            String code = String.valueOf(m.get("code"));
            Object val = m.get("valeur");
            Object prec = m.get("precedent");
            out.add(List.of(code, LIBELLES_RECAP.getOrDefault(code, code),
                    val == null ? "—" : String.valueOf(val), prec == null ? "—" : String.valueOf(prec)));
        }
        return out;
    }

    // ─── Utilitaires ───────────────────────────────────────────────────────

    private static boolean retenu(FormulaireBase f, int annee) {
        boolean valide = f.getStatutValidation() == StatutValidation.VALIDE
                || f.getStatutValidation() == StatutValidation.VERROUILLE;
        return valide && (f.getAnneeReference() == null || f.getAnneeReference() == annee);
    }

    private static boolean enVigueur(LocalDate debut, LocalDate fin, int annee) {
        if (debut != null && debut.isAfter(LocalDate.of(annee, 12, 31))) return false;
        return fin == null || !fin.isBefore(LocalDate.of(annee, 1, 1));
    }

    private static List<String> colonnes(boolean avecCin, String... cols) {
        List<String> l = new ArrayList<>();
        l.add(cols[0]);
        if (avecCin) l.add("CIN");
        l.addAll(Arrays.asList(cols).subList(1, cols.length));
        return l;
    }

    private static List<String> ligneAvecCin(boolean avecCin, PersonneRapport p, String... cells) {
        List<String> l = new ArrayList<>();
        l.add(cells[0]);
        if (avecCin) l.add(v(p.getCin()));
        l.addAll(Arrays.asList(cells).subList(1, cells.length));
        return l;
    }

    private static String nom(PersonneRapport p) {
        return ((p.getPrenom() == null ? "" : p.getPrenom() + " ") + (p.getNom() == null ? "" : p.getNom())).trim();
    }

    private static String montant(Object o) {
        return o == null ? "—" : String.format(Locale.FRANCE, "%,.3f", Double.parseDouble(String.valueOf(o)));
    }

    private static String v(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private <T> List<T> charger(Class<T> cls) {
        return em.createQuery("select x from " + cls.getSimpleName() + " x", cls).getResultList();
    }
}
