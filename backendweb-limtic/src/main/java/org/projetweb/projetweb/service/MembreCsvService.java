package org.projetweb.projetweb.service;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.ChercheurDtos.CreationChercheurRequest;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.*;
import org.projetweb.projetweb.repository.*;
import org.projetweb.projetweb.service.csv.CsvUtil;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MembreCsvService {

    // "corps" est calcule a partir du grade : exporte, jamais lu a l'import.
    private static final List<String> COL_CHERCHEURS = List.of("nom", "prenom", "email", "telephone",
            "institution", "axes", "grade", "corps", "specialite", "bureau", "etablissement",
            "statut", "categorie", "dateEntree", "dateSortie", "orcid", "cin");
    private static final List<String> REQ_CHERCHEURS = List.of("nom", "prenom", "email", "telephone",
            "institution", "axes");

    private static final List<String> COL_DOCTORANTS = List.of("nom", "prenom", "cin", "etablissement",
            "sujetThese", "directeurs", "anneePremiereInscription", "statut", "dateSoutenance",
            "mention", "axe", "dateInscription");
    private static final List<String> REQ_DOCTORANTS = List.of("nom", "prenom", "cin", "sujetThese", "directeurs");

    private static final List<String> COL_MASTERIENS = List.of("nom", "prenom", "cin", "etablissement",
            "sujetMemoire", "encadrants", "promotion", "anneePremiereInscription", "statut",
            "dateSoutenance", "mention", "axe");
    private static final List<String> REQ_MASTERIENS = List.of("nom", "prenom", "cin", "sujetMemoire", "encadrants");

    private static final List<String> COL_CADRES = List.of("nom", "prenom", "cin", "etablissement",
            "grade", "dateEntree", "dateSortie");
    private static final List<String> REQ_CADRES = List.of("nom", "prenom", "cin", "grade");

    private final AuditService audit;
    private final ChercheurRepository chercheurRepository;
    private final DoctorantRepository doctorantRepository;
    private final MasterienRepository masterienRepository;
    private final CadreEquivalentRepository cadreRepository;
    private final EtablissementRepository etablissementRepository;
    private final DomaineRepository domaineRepository;
    private final CompteRepository compteRepository;
    private final CinService cinService;
    private final GradeCorpsService gradeCorpsService;
    private final ChercheurService chercheurService;
    private final DoctorantService doctorantService;
    private final MasterienService masterienService;
    private final CadreEquivalentService cadreService;

    /**
     * Resultat du traitement d'une ligne : doublon (motif) ou importee (+ mot de passe provisoire et identifiant
     * de la fiche creee, pour l'annulation d'un import de l'assistant).
     */
    public record Resultat(String doublon, String motDePasseProvisoire, Long id) {
        static Resultat importee(Long id) {
            return new Resultat(null, null, id);
        }

        static Resultat importee(Long id, String motDePasse) {
            return new Resultat(null, motDePasse, id);
        }

        static Resultat doublon(String motif) {
            return new Resultat(motif, null, null);
        }
    }

    /**
     * Import d'une ligne deja associee (assistant /admin/import du front, phase 5) : memes regles que l'import
     * CSV ; la ligne est enregistree dans sa propre transaction (services des membres).
     */
    public Resultat importerLigne(String categorie, CsvUtil.Ligne ligne) {
        colonnes(categorie);
        return traiter(categorie, ligne);
    }

    // ═══ Export ════════════════════════════════════════════════════════════

    public byte[] modele(String categorie) {
        return CsvUtil.ecrire(colonnes(categorie), List.of());
    }

    /** corps : filtre reserve aux chercheurs (null = tous). */
    @Transactional(readOnly = true)
    public byte[] exporter(String categorie, boolean avecCin, Corps corps) {
        if (corps != null && !"chercheurs".equals(categorie)) {
            throw new IllegalArgumentException("Le filtre corps ne s'applique qu'aux chercheurs.");
        }
        byte[] csv = switch (categorie) {
            case "chercheurs" -> CsvUtil.ecrire(COL_CHERCHEURS, chercheurRepository.findAll().stream()
                    .filter(c -> corps == null || corps == gradeCorpsService.corpsDe(c.getGrade()))
                    .sorted(Comparator.comparing((Chercheur c) -> nomTri(c)))
                    .map(c -> ligneChercheur(c, avecCin)).toList());
            case "doctorants" -> CsvUtil.ecrire(COL_DOCTORANTS, doctorantRepository.findAll().stream()
                    .sorted(Comparator.comparing((Doctorant d) -> d.getNom(), String.CASE_INSENSITIVE_ORDER))
                    .map(d -> ligne(d.getNom(), d.getPrenom(), avecCin ? d.getCin() : "",
                            etab(d.getEtablissement()), d.getSujetThese(), emails(d.getDirecteurs()),
                            d.getAnneePremiereInscription(), d.getStatut(), d.getDateSoutenance(),
                            d.getMention(), axe(d.getAxe()))).toList());
            case "masteriens" -> CsvUtil.ecrire(COL_MASTERIENS, masterienRepository.findAll().stream()
                    .sorted(Comparator.comparing((Masterien m) -> m.getNom(), String.CASE_INSENSITIVE_ORDER))
                    .map(m -> ligne(m.getNom(), m.getPrenom(), avecCin ? m.getCin() : "",
                            etab(m.getEtablissement()), m.getSujetMemoire(), emails(m.getEncadrants()),
                            m.getPromotion(), m.getAnneePremiereInscription(), m.getStatut(),
                            m.getDateSoutenance(), m.getMention(), axe(m.getAxe()))).toList());
            case "cadres" -> CsvUtil.ecrire(COL_CADRES, cadreRepository.findAll().stream()
                    .sorted(Comparator.comparing((CadreEquivalent c) -> c.getNom(), String.CASE_INSENSITIVE_ORDER))
                    .map(c -> ligne(c.getNom(), c.getPrenom(), avecCin ? c.getCin() : "",
                            etab(c.getEtablissement()), c.getGrade(), c.getDateEntree(),
                            c.getDateSortie())).toList());
            default -> throw categorieInconnue(categorie);
        };
        int lignes = Math.max(0, new String(csv, java.nio.charset.StandardCharsets.UTF_8).split("\r\n", -1).length - 2);
        audit.enregistrer(EvenementAudit.de(ActionAudit.EXPORT, TypeAudit.deCategorie(categorie), null,
                        "Export CSV : " + categorie + (corps == null ? "" : " (corps " + corps + ")") + ", " + lignes + " ligne(s)")
                .motif(avecCin ? "Export avec CIN en clair" : null)
                .apres(DonneesAudit.etat("categorie", categorie, "avecCin", avecCin, "corps", corps, "lignes", lignes)));
        return csv;
    }

    private List<String> ligneChercheur(Chercheur c, boolean avecCin) {
        Compte co = c.getCompte();
        return ligne(co == null ? "" : co.getNom(), co == null ? "" : co.getPrenom(),
                co == null ? "" : co.getEmail(), c.getTelephone(), c.getInstitution(),
                c.getDomaines().stream().map(Domaine::getNom).collect(Collectors.joining("|")),
                c.getGrade(), gradeCorpsService.corpsDe(c.getGrade()), c.getSpecialite(), c.getBureau(),
                etab(c.getEtablissement()), c.getStatut(), c.getCategorie(), c.getDateEntree(),
                c.getDateSortie(), c.getOrcid(), avecCin ? c.getCin() : "");
    }

    // ═══ Import ════════════════════════════════════════════════════════════

    /**
     * Pas de @Transactional ici : chaque ligne est enregistree dans sa propre transaction.
     * Journal : origine IMPORT pour les fiches créées, puis une entrée IMPORT récapitulative.
     */
    public ImportRapportDto importer(String categorie, byte[] contenu) {
        AuditService.Contexte ctx = audit.capturer();
        AuditService.Contexte contexte = (ctx == null ? new AuditService.Contexte(null, null, null, null) : ctx)
                .origine(OrigineAudit.IMPORT);
        ImportRapportDto r = audit.avec(contexte, () -> importerCsv(categorie, contenu));
        audit.enregistrer(EvenementAudit.de(ActionAudit.IMPORT, TypeAudit.deCategorie(categorie), null,
                        "Import CSV de " + categorie + " : " + r.importees() + " importée(s), " + r.rejetees()
                                + " rejetée(s), " + r.doublons() + " doublon(s)")
                .origine(OrigineAudit.IMPORT).fichier(null, r.total())
                .apres(DonneesAudit.etat("importees", r.importees(), "rejetees", r.rejetees(), "doublons", r.doublons())));
        return r;
    }

    private ImportRapportDto importerCsv(String categorie, byte[] contenu) {
        List<String> requises = switch (categorie) {
            case "chercheurs" -> REQ_CHERCHEURS;
            case "doctorants" -> REQ_DOCTORANTS;
            case "masteriens" -> REQ_MASTERIENS;
            case "cadres" -> REQ_CADRES;
            default -> throw categorieInconnue(categorie);
        };

        CsvUtil.Fichier fichier = CsvUtil.lire(contenu);
        List<String> manquantes = requises.stream()
                .filter(c -> !fichier.entetes().contains(CsvUtil.normaliser(c))).toList();
        if (!manquantes.isEmpty()) {
            throw new IllegalArgumentException("Colonnes manquantes : " + String.join(", ", manquantes) + ".");
        }

        Set<String> connues = colonnes(categorie).stream().map(CsvUtil::normaliser).collect(Collectors.toSet());
        List<String> ignorees = fichier.entetes().stream()
                .filter(e -> !e.isBlank() && !connues.contains(e)).toList();

        List<LigneImportDto> rapport = new ArrayList<>();
        int importees = 0, rejetees = 0, doublons = 0;

        for (CsvUtil.Ligne l : fichier.lignes()) {
            try {
                Resultat r = traiter(categorie, l);
                if (r.doublon() == null) {
                    importees++;
                    rapport.add(new LigneImportDto(l.numero(), StatutLigneImport.IMPORTEE, "Importée",
                            r.motDePasseProvisoire()));
                } else {
                    doublons++;
                    rapport.add(new LigneImportDto(l.numero(), StatutLigneImport.DOUBLON, r.doublon(), null));
                }
            } catch (DataIntegrityViolationException e) {
                rejetees++;
                rapport.add(new LigneImportDto(l.numero(), StatutLigneImport.REJETEE,
                        "Valeur déjà utilisée ou contrainte de base de données violée.", null));
            } catch (RuntimeException e) {
                rejetees++;
                rapport.add(new LigneImportDto(l.numero(), StatutLigneImport.REJETEE,
                        e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName(), null));
            }
        }

        String avertissement = rapport.stream().anyMatch(x -> x.motDePasseProvisoire() != null)
                ? "Les mots de passe provisoires ne sont affichés qu'une seule fois, dans cette réponse. "
                + "Transmettez-les aux chercheurs : ils devront le changer à leur première connexion."
                : null;

        return new ImportRapportDto(categorie, fichier.lignes().size(), importees, rejetees, doublons,
                ignorees, avertissement, rapport);
    }

    private Resultat traiter(String categorie, CsvUtil.Ligne l) {
        return switch (categorie) {
            case "chercheurs" -> importerChercheur(l);
            case "doctorants" -> importerDoctorant(l);
            case "masteriens" -> importerMasterien(l);
            default -> importerCadre(l);
        };
    }

    private Resultat importerChercheur(CsvUtil.Ligne l) {
        Saisie.exiger(l.get("nom"), "Le nom");
        Saisie.exiger(l.get("prenom"), "Le prénom");
        Saisie.exiger(l.get("email"), "L'email");
        // Téléphone facultatif (absent de l'assistant d'import du front) ; valeur unique quand elle est donnée.
        Saisie.exiger(l.get("institution"), "L'institution");
        if (compteRepository.existsByEmail(l.get("email"))) {
            return Resultat.doublon("Email déjà présent : " + l.get("email"));
        }
        if (cinService.existe(l.get("cin"))) return Resultat.doublon("CIN déjà présent.");

        List<Long> axes = idsAxes(l.get("axes"));
        if (axes.isEmpty()) throw new IllegalArgumentException("Au moins un axe de recherche est requis.");

        String motDePasse = MotDePasseProvisoire.generer();
        Chercheur cree = chercheurService.creerChercheur(CreationChercheurRequest.builder()
                .nom(l.get("nom")).prenom(l.get("prenom")).email(l.get("email"))
                .motDePasse(motDePasse).motDePasseProvisoire(true)
                .telephone(l.get("telephone").isBlank() ? null : l.get("telephone")).institution(l.get("institution")).domaineIds(axes)
                .grade(l.get("grade")).specialite(l.get("specialite")).bureau(l.get("bureau"))
                .etablissementId(idEtablissement(l.get("etablissement")))
                .statut(enumeration(StatutChercheur.class, l.get("statut")))
                .categorie(enumeration(CategorieMembre.class, l.get("categorie")))
                .dateEntree(date(l.get("dateEntree"))).dateSortie(date(l.get("dateSortie")))
                .orcid(l.get("orcid")).cin(l.get("cin"))
                .build());
        return Resultat.importee(cree.getId(), motDePasse);
    }

    private Resultat importerDoctorant(CsvUtil.Ligne l) {
        if (cinService.existe(l.get("cin"))) return Resultat.doublon("CIN déjà présent.");
        LocalDate inscription = date(l.get("dateInscription"));
        Integer premiere = entier(l.get("anneePremiereInscription"));
        if (premiere == null && inscription != null) premiere = inscription.getYear();
        return Resultat.importee(doctorantService.creer(new DoctorantRequest(
                l.get("nom"), l.get("prenom"), l.get("cin"),
                idEtablissement(l.get("etablissement")), l.get("sujetThese"),
                idsChercheurs(l.get("directeurs")), inscription, premiere,
                enumeration(StatutDoctorant.class, l.get("statut")),
                date(l.get("dateSoutenance")), l.get("mention"), idAxe(l.get("axe")), null)).id());
    }

    private Resultat importerMasterien(CsvUtil.Ligne l) {
        if (cinService.existe(l.get("cin"))) return Resultat.doublon("CIN déjà présent.");
        return Resultat.importee(masterienService.creer(new MasterienRequest(
                l.get("nom"), l.get("prenom"), l.get("cin"),
                idEtablissement(l.get("etablissement")), l.get("sujetMemoire"),
                idsChercheurs(l.get("encadrants")), l.get("promotion"),
                entier(l.get("anneePremiereInscription")),
                enumeration(StatutMasterien.class, l.get("statut")),
                date(l.get("dateSoutenance")), l.get("mention"), idAxe(l.get("axe")), null)).id());
    }

    private Resultat importerCadre(CsvUtil.Ligne l) {
        if (cinService.existe(l.get("cin"))) return Resultat.doublon("CIN déjà présent.");
        return Resultat.importee(cadreService.creer(new CadreRequest(
                l.get("nom"), l.get("prenom"), l.get("cin"),
                idEtablissement(l.get("etablissement")), l.get("grade"),
                date(l.get("dateEntree")), date(l.get("dateSortie")), null)).id());
    }

    // ═══ Resolution des references (par nom ou email) ══════════════════════

    private Long idEtablissement(String nom) {
        if (nom.isBlank()) return null;
        return etablissement(nom).map(Etablissement::getId)
                .orElseThrow(() -> new IllegalArgumentException("Établissement introuvable : " + nom));
    }

    /**
     * Etablissement par son nom exact, sinon par la partie avant la virgule (« ISI, Université de Tunis
     * El Manar », format de l'assistant du front) ou un nom qui la contient (« ISI » → « ISI El Manar »).
     */
    public Optional<Etablissement> etablissement(String valeur) {
        if (valeur == null || valeur.isBlank()) return Optional.empty();
        String v = valeur.trim();
        Optional<Etablissement> exact = etablissementRepository.findByNomIgnoreCase(v);
        if (exact.isPresent()) return exact;
        String court = cle(v.contains(",") ? v.substring(0, v.indexOf(',')) : v);
        List<Etablissement> tous = etablissementRepository.findAll();
        return tous.stream().filter(e -> cle(e.getNom()).equals(court)).findFirst()
                .or(() -> tous.stream().filter(e -> cle(e.getNom()).startsWith(court + " ")).findFirst());
    }

    private static String cle(String s) {
        return Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase().replaceAll("[^a-z0-9]+", " ").trim();
    }

    private Long idAxe(String nom) {
        if (nom.isBlank()) return null;
        return trouverAxe(nom, domaineRepository.findAll());
    }

    private List<Long> idsAxes(String valeur) {
        List<Domaine> tous = domaineRepository.findAll();
        return separer(valeur).stream().map(n -> trouverAxe(n, tous)).toList();
    }

    private Long trouverAxe(String nom, List<Domaine> tous) {
        return tous.stream().filter(d -> cle(d.getNom()).equals(cle(nom))).map(Domaine::getId)
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Axe de recherche introuvable : " + nom));
    }

    private List<Long> idsChercheurs(String valeur) {
        List<Long> ids = new ArrayList<>();
        for (String v : separer(valeur)) ids.add(chercheur(v).getId());
        return ids;
    }

    /** Chercheur par son e-mail, ou par « Prénom Nom » / « Nom Prénom » (accents et casse ignorés). */
    public Chercheur chercheur(String valeur) {
        String v = valeur.trim();
        if (v.contains("@")) {
            Compte compte = compteRepository.findByEmail(v)
                    .orElseThrow(() -> new IllegalArgumentException("Chercheur introuvable (email) : " + v));
            return chercheurRepository.findByCompteId(compte.getId())
                    .orElseThrow(() -> new IllegalArgumentException("Aucun chercheur pour l'email : " + v));
        }
        String n = cle(v);
        List<Chercheur> trouves = chercheurRepository.findAll().stream().filter(c -> c.getCompte() != null
                && (cle(c.getCompte().getPrenom() + " " + c.getCompte().getNom()).equals(n)
                || cle(c.getCompte().getNom() + " " + c.getCompte().getPrenom()).equals(n))).toList();
        if (trouves.isEmpty()) {
            throw new IllegalArgumentException("Chercheur introuvable : « " + v
                    + " » ne correspond à aucun chercheur du laboratoire.");
        }
        if (trouves.size() > 1) throw new IllegalArgumentException("Plusieurs chercheurs s'appellent « " + v + " » : utilisez l'e-mail.");
        return trouves.get(0);
    }

    /** Axe de recherche par son nom (accents et casse ignorés) ; vide si inconnu. */
    public Optional<Domaine> axe(String nom) {
        if (nom == null || nom.isBlank()) return Optional.empty();
        String n = cle(nom);
        return domaineRepository.findAll().stream().filter(d -> cle(d.getNom()).equals(n)).findFirst();
    }

    // ═══ Conversions ═══════════════════════════════════════════════════════

    private static List<String> separer(String valeur) {
        if (valeur == null || valeur.isBlank()) return List.of();
        return Arrays.stream(valeur.split("\\|")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    private static Integer entier(String v) {
        if (v == null || v.isBlank()) return null;
        try {
            return Integer.valueOf(v.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Valeur numérique invalide : " + v);
        }
    }

    private static LocalDate date(String v) {
        if (v == null || v.isBlank()) return null;
        try {
            return LocalDate.parse(v.trim());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Date invalide (format attendu AAAA-MM-JJ) : " + v);
        }
    }

    private static <E extends Enum<E>> E enumeration(Class<E> type, String v) {
        if (v == null || v.isBlank()) return null;
        String cle = Normalizer.normalize(v.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toUpperCase().replace(' ', '_').replace('-', '_');
        try {
            return Enum.valueOf(type, cle);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Valeur invalide « " + v + " » (attendues : "
                    + Arrays.toString(type.getEnumConstants()) + ").");
        }
    }

    // ═══ Utilitaires ═══════════════════════════════════════════════════════

    private List<String> colonnes(String categorie) {
        return switch (categorie) {
            case "chercheurs" -> COL_CHERCHEURS;
            case "doctorants" -> COL_DOCTORANTS;
            case "masteriens" -> COL_MASTERIENS;
            case "cadres" -> COL_CADRES;
            default -> throw categorieInconnue(categorie);
        };
    }

    private static IllegalArgumentException categorieInconnue(String categorie) {
        return new IllegalArgumentException("Catégorie inconnue : " + categorie
                + " (attendues : chercheurs, doctorants, masteriens, cadres).");
    }

    private static List<String> ligne(Object... valeurs) {
        List<String> sortie = new ArrayList<>();
        for (Object o : valeurs) sortie.add(o == null ? "" : o.toString());
        return sortie;
    }

    private static String emails(List<Chercheur> liste) {
        return liste.stream().map(c -> c.getCompte() == null ? "" : c.getCompte().getEmail())
                .collect(Collectors.joining("|"));
    }

    private static String etab(Etablissement e) {
        return e == null ? "" : e.getNom();
    }

    private static String axe(Domaine d) {
        return d == null ? "" : d.getNom();
    }

    private static String nomTri(Chercheur c) {
        return c.getCompte() == null || c.getCompte().getNom() == null ? "" : c.getCompte().getNom().toLowerCase();
    }
}