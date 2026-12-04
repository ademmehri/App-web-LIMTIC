package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.PublicationDtos.PublicationDetailsDto;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationDetailsDto.AuteurDto;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationResponse;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.Publication.TypePublication;
import org.projetweb.projetweb.model.Publication.Visibilite;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DoctorantRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Modèle bibliographique des publications (BUG-10) : validation par type, auteurs ordonnés reliés aux fiches
 * du laboratoire, axes, et conversion vers le format de l'assistant du front.
 */
@Service
public class PublicationDetailsService {

    static final int MAX_AUTEURS = 50;
    private static final Set<String> QUARTILES = Set.of("Q1", "Q2", "Q3", "Q4");
    private static final Set<String> RANGS_CORE = Set.of("A*", "A", "B", "C");
    private static final Pattern ISSN = Pattern.compile("^\\d{4}-\\d{3}[\\dX]$");
    private static final Pattern ID_FIN_SLUG = Pattern.compile("(?:^|-)(\\d+)$");

    private final ChercheurRepository chercheurs;
    private final DoctorantRepository doctorants;
    private final DomaineRepository domaines;

    public PublicationDetailsService(ChercheurRepository chercheurs, DoctorantRepository doctorants,
                                     DomaineRepository domaines) {
        this.chercheurs = chercheurs;
        this.doctorants = doctorants;
        this.domaines = domaines;
    }

    /**
     * Valide les détails et les applique à la publication. Sans liste d'auteurs, le déposant est l'auteur
     * unique (relié à sa fiche s'il en a une). Lève {@link IllegalArgumentException} (400) au premier défaut.
     */
    public void appliquer(Publication p, PublicationDetailsDto d, Compte deposant) {
        if (d == null) throw new IllegalArgumentException("Les détails de la publication (type, support, auteurs) sont obligatoires.");
        TypePublication type = type(d.getType());
        p.setType(type);
        p.setRevue(null);
        p.setConference(null);
        p.setOuvrage(null);
        p.setInstitution(null);
        p.setNumeroRapport(null);
        p.setQuartile(null);
        p.setRangCore(null);
        p.setFacteurImpact(null);
        p.setLieu(null);
        p.setPays(null);
        p.setDateConferenceDebut(null);
        p.setDateConferenceFin(null);

        switch (type) {
            case REVUE -> {
                p.setRevue(exiger(d.getJournal(), "Indiquez le nom de la revue."));
                p.setQuartile(choix(d.getQuartile(), QUARTILES, "Quartile attendu : Q1, Q2, Q3 ou Q4."));
                p.setFacteurImpact(facteurImpact(d.getFacteurImpact()));
            }
            case CONFERENCE_INTERNATIONALE, CONFERENCE_NATIONALE -> {
                p.setConference(exiger(d.getConference(), "Indiquez le nom de la conférence."));
                p.setLieu(texte(d.getLieu(), 150));
                p.setPays(texte(d.getPays(), 100));
                p.setRangCore(choix(d.getRangCore(), RANGS_CORE, "Rang CORE attendu : A*, A, B ou C."));
                LocalDate debut = date(d.getDateDebut(), "date de début"), fin = date(d.getDateFin(), "date de fin");
                if (debut != null && fin != null && fin.isBefore(debut)) {
                    throw new IllegalArgumentException("La date de fin de la conférence précède la date de début.");
                }
                p.setDateConferenceDebut(debut);
                p.setDateConferenceFin(fin);
            }
            case CHAPITRE -> {
                p.setOuvrage(exiger(d.getOuvrage(), "Indiquez le titre de l’ouvrage."));
                exiger(d.getEditeur(), "Indiquez l’éditeur.");
            }
            case OUVRAGE -> exiger(d.getEditeur(), "Indiquez l’éditeur.");
            case RAPPORT_TECHNIQUE -> {
                p.setInstitution(exiger(d.getInstitution(), "Indiquez l’institution."));
                p.setNumeroRapport(texte(d.getNumeroRapport(), 50));
            }
        }
        p.setEditeur(texte(d.getEditeur(), 255));
        p.setVolume(texte(d.getVolume(), 30));
        p.setNumero(texte(d.getNumero(), 30));
        p.setPages(texte(d.getPages(), 30));
        p.setIssn(issn(d.getIssn()));
        p.setIsbn(isbn(d.getIsbn()));
        p.setIndexations(indexations(d.getIndexation()));
        p.setVisibilite(visibilite(d.getVisibilite()));
        p.getAxes().clear();
        p.getAxes().addAll(axes(d.getAxes()));
        p.remplacerAuteurs(auteurs(d.getAuteurs(), deposant));
    }

    // ── Lecture ────────────────────────────────────────────────────────────

    public PublicationDetailsDto details(Publication p) {
        return PublicationDetailsDto.builder()
                .type(p.getType() == null ? null : p.getType().name())
                .journal(vide(p.getRevue())).volume(vide(p.getVolume())).numero(vide(p.getNumero()))
                .pages(vide(p.getPages())).issn(vide(p.getIssn())).quartile(vide(p.getQuartile()))
                .facteurImpact(p.getFacteurImpact() == null ? "" : p.getFacteurImpact().stripTrailingZeros().toPlainString())
                .indexation(new ArrayList<>(p.getIndexations()))
                .conference(vide(p.getConference())).lieu(vide(p.getLieu())).pays(vide(p.getPays()))
                .dateDebut(p.getDateConferenceDebut() == null ? "" : p.getDateConferenceDebut().toString())
                .dateFin(p.getDateConferenceFin() == null ? "" : p.getDateConferenceFin().toString())
                .rangCore(vide(p.getRangCore()))
                .ouvrage(vide(p.getOuvrage())).editeur(vide(p.getEditeur())).isbn(vide(p.getIsbn()))
                .institution(vide(p.getInstitution())).numeroRapport(vide(p.getNumeroRapport()))
                .auteurs(p.getAuteurs().stream().map(PublicationDetailsService::auteur).toList())
                .axes(p.getAxes().stream().map(Domaine::getId).sorted().toList())
                .visibilite(p.visibiliteEffective().name())
                .build();
    }

    /** Champs bibliographiques de la réponse. */
    public void completer(PublicationResponse r, Publication p) {
        r.setType(p.getType() == null ? null : p.getType().name());
        r.setVenue(venue(p));
        r.setEditeur(p.getEditeur());
        r.setIndexations(new ArrayList<>(p.getIndexations()));
        r.setQuartile(p.getQuartile());
        r.setClassement(p.getQuartile() != null ? new PublicationResponse.Classement("SJR", p.getQuartile())
                : p.getRangCore() != null ? new PublicationResponse.Classement("CORE", p.getRangCore()) : null);
        r.setAxes(p.getAxes().stream().sorted(Comparator.comparing(Domaine::getId))
                .map(a -> new PublicationResponse.AxeRef(a.getId(), a.getNom())).toList());
        r.setVisibilite(p.visibiliteEffective().name());
        r.setPdfPublic(StringUtils.hasText(p.getCheminFichierPdf()) && p.visibiliteEffective() == Visibilite.PUBLIC);
        r.setMotifRejet(p.getMotifRejet());
        r.setDetails(details(p));
        if (!p.getAuteurs().isEmpty()) r.setAuteurNomComplet(auteursTexte(p));
    }

    /** Revue, conférence, ouvrage ou institution. */
    public static String venue(Publication p) {
        if (p.getType() == null) return null;
        return switch (p.getType()) {
            case REVUE -> p.getRevue();
            case CONFERENCE_INTERNATIONALE, CONFERENCE_NATIONALE -> p.getConference();
            case CHAPITRE -> p.getOuvrage();
            case OUVRAGE -> p.getEditeur();
            case RAPPORT_TECHNIQUE -> p.getInstitution();
        };
    }

    /** « Prénom Nom, Prénom Nom » dans l'ordre de signature ; à défaut, le déposant. */
    public static String auteursTexte(Publication p) {
        if (p.getAuteurs().isEmpty()) {
            Compte c = p.getCompte();
            return c == null ? null : ((c.getPrenom() == null ? "" : c.getPrenom()) + " " + (c.getNom() == null ? "" : c.getNom())).trim();
        }
        return p.getAuteurs().stream().map(AuteurPublication::nomComplet).collect(Collectors.joining(", "));
    }

    /** Indexation lisible : bases d'indexation et quartile (« Scopus, Web of Science · Q1 »), sinon « SJR Q1 ». */
    public static String indexationTexte(Publication p) {
        String bases = String.join(", ", p.getIndexations());
        if (p.getQuartile() != null) return bases.isEmpty() ? "SJR " + p.getQuartile() : bases + " · " + p.getQuartile();
        if (p.getRangCore() != null) return bases.isEmpty() ? "CORE " + p.getRangCore() : bases + " · CORE " + p.getRangCore();
        return bases.isEmpty() ? null : bases;
    }

    private static AuteurDto auteur(AuteurPublication a) {
        Chercheur c = a.getChercheur();
        Doctorant d = a.getDoctorant();
        String ref = null, kind = null, photo = null;
        if (c != null) {
            Compte compte = c.getCompte();
            ref = slug(compte == null ? a.getNom() : compte.getNom(), compte == null ? a.getPrenom() : compte.getPrenom(), c.getId());
            kind = "chercheur";
            photo = c.getPhotoUrl();
        } else if (d != null) {
            ref = slug(d.getNom(), d.getPrenom(), d.getId());
            kind = "doctorant";
            photo = d.getPhotoUrl();
        }
        return AuteurDto.builder()
                .key((a.isInterne() ? "i-" : "e-") + (ref != null ? ref : a.getOrdre() + "-" + a.getNom()))
                .interne(a.isInterne()).ref(ref).kind(kind)
                .prenom(a.getPrenom()).nom(a.getNom()).etablissement(a.getEtablissement()).photoUrl(photo)
                .chercheurId(c == null ? null : c.getId()).doctorantId(d == null ? null : d.getId())
                .build();
    }

    /** Même slug que le front ({@code personSlug} : « nom prénom » sans accents, puis l'identifiant). */
    static String slug(String nom, String prenom, Long id) {
        String base = java.text.Normalizer.normalize(((nom == null ? "" : nom) + " " + (prenom == null ? "" : prenom)),
                        java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        return base.isEmpty() ? String.valueOf(id) : base + "-" + id;
    }

    // ── Validation ─────────────────────────────────────────────────────────

    private static TypePublication type(String t) {
        if (!StringUtils.hasText(t)) throw new IllegalArgumentException("Choisissez le type de publication.");
        try {
            return TypePublication.valueOf(t.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Type de publication inconnu : " + t);
        }
    }

    private static Visibilite visibilite(String v) {
        if (!StringUtils.hasText(v)) return Visibilite.PUBLIC;
        try {
            return Visibilite.valueOf(v.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Visibilité inconnue : " + v);
        }
    }

    private static String exiger(String v, String message) {
        if (!StringUtils.hasText(v)) throw new IllegalArgumentException(message);
        return texte(v, 255);
    }

    private static String texte(String v, int max) {
        if (!StringUtils.hasText(v)) return null;
        String t = v.trim();
        if (t.length() > max) throw new IllegalArgumentException("Valeur trop longue (" + max + " caractères au plus) : " + t.substring(0, 30) + "…");
        return t;
    }

    private static String choix(String v, Set<String> permis, String message) {
        if (!StringUtils.hasText(v)) return null;
        String t = v.trim().toUpperCase(Locale.ROOT);
        if (!permis.contains(t)) throw new IllegalArgumentException(message);
        return t;
    }

    private static BigDecimal facteurImpact(String v) {
        if (!StringUtils.hasText(v)) return null;
        try {
            BigDecimal b = new BigDecimal(v.trim().replace(',', '.'));
            if (b.signum() < 0 || b.compareTo(new BigDecimal("9999")) > 0) throw new NumberFormatException();
            return b;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Facteur d’impact invalide : " + v);
        }
    }

    private static LocalDate date(String v, String libelle) {
        if (!StringUtils.hasText(v)) return null;
        try {
            return LocalDate.parse(v.trim());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Format de la " + libelle + " attendu : AAAA-MM-JJ.");
        }
    }

    private static String issn(String v) {
        if (!StringUtils.hasText(v)) return null;
        String t = v.trim().toUpperCase(Locale.ROOT);
        if (t.matches("^\\d{7}[\\dX]$")) t = t.substring(0, 4) + "-" + t.substring(4);
        if (!ISSN.matcher(t).matches()) throw new IllegalArgumentException("ISSN attendu : 1234-567X.");
        return t;
    }

    private static String isbn(String v) {
        if (!StringUtils.hasText(v)) return null;
        String chiffres = v.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (!chiffres.matches("^(\\d{9}[\\dX]|\\d{13})$")) throw new IllegalArgumentException("ISBN attendu : 10 ou 13 chiffres.");
        return v.trim();
    }

    private static List<String> indexations(List<String> l) {
        if (l == null) return new ArrayList<>();
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (String s : l) {
            if (StringUtils.hasText(s)) out.add(texte(s, 60));
        }
        return new ArrayList<>(out);
    }

    private Set<Domaine> axes(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return Set.of();
        Set<Long> uniques = new LinkedHashSet<>(ids);
        List<Domaine> trouves = domaines.findAllById(uniques);
        if (trouves.size() != uniques.size()) throw new IllegalArgumentException("Axe de recherche inconnu.");
        return new LinkedHashSet<>(trouves);
    }

    private List<AuteurPublication> auteurs(List<AuteurDto> l, Compte deposant) {
        List<AuteurPublication> out = new ArrayList<>();
        if (l == null || l.isEmpty()) {
            out.add(deposant(deposant));
            return out;
        }
        if (l.size() > MAX_AUTEURS) throw new IllegalArgumentException("Au plus " + MAX_AUTEURS + " auteurs.");
        Set<String> fiches = new HashSet<>();
        for (AuteurDto a : l) {
            if (a == null) continue;
            AuteurPublication ap = AuteurPublication.builder()
                    .prenom(exigerCourt(a.getPrenom(), "Indiquez le prénom de chaque auteur."))
                    .nom(exigerCourt(a.getNom(), "Indiquez le nom de chaque auteur."))
                    .etablissement(texte(a.getEtablissement(), 200))
                    .interne(a.isInterne())
                    .build();
            if (a.isInterne()) relier(ap, a);
            String fiche = ap.getChercheur() != null ? "c" + ap.getChercheur().getId()
                    : ap.getDoctorant() != null ? "d" + ap.getDoctorant().getId() : null;
            if (fiche != null && !fiches.add(fiche)) throw new IllegalArgumentException("Un auteur figure deux fois : " + ap.nomComplet());
            out.add(ap);
        }
        if (out.isEmpty()) out.add(deposant(deposant));
        if (out.stream().noneMatch(AuteurPublication::isInterne)) {
            throw new IllegalArgumentException("Au moins un auteur doit être membre du LIMTIC.");
        }
        return out;
    }

    private static String exigerCourt(String v, String message) {
        if (!StringUtils.hasText(v)) throw new IllegalArgumentException(message);
        return texte(v, 100);
    }

    /** Fiche désignée par le slug (identifiant final) et le genre ; à défaut, chercheur homonyme. */
    private void relier(AuteurPublication ap, AuteurDto a) {
        Long id = a.getChercheurId() != null ? a.getChercheurId() : a.getDoctorantId() != null ? a.getDoctorantId() : idDuSlug(a.getRef());
        boolean doctorant = "doctorant".equalsIgnoreCase(a.getKind()) || (a.getChercheurId() == null && a.getDoctorantId() != null);
        if (id != null) {
            if (doctorant) doctorants.findById(id).ifPresent(ap::setDoctorant);
            else chercheurs.findById(id).ifPresent(ap::setChercheur);
        }
        if (ap.getChercheur() == null && ap.getDoctorant() == null && !doctorant) {
            chercheurs.findAll().stream().filter(c -> c.getCompte() != null
                            && memeNom(c.getCompte().getPrenom(), ap.getPrenom()) && memeNom(c.getCompte().getNom(), ap.getNom()))
                    .findFirst().ifPresent(ap::setChercheur);
        }
    }

    private AuteurPublication deposant(Compte c) {
        if (c == null) throw new IllegalArgumentException("Ajoutez au moins un auteur.");
        AuteurPublication ap = AuteurPublication.builder().prenom(nz(c.getPrenom())).nom(nz(c.getNom()))
                .etablissement("LIMTIC").interne(true).build();
        chercheurs.findByCompteId(c.getId()).ifPresent(ap::setChercheur);
        return ap;
    }

    static Long idDuSlug(String slug) {
        if (slug == null) return null;
        Matcher m = ID_FIN_SLUG.matcher(slug.trim());
        return m.find() ? Long.valueOf(m.group(1)) : null;
    }

    private static boolean memeNom(String a, String b) {
        return a != null && b != null && norm(a).equals(norm(b));
    }

    private static String norm(String s) {
        return java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).trim();
    }

    private static String nz(String s) {
        return s == null || s.isBlank() ? "—" : s;
    }

    private static String vide(String s) {
        return s == null ? "" : s;
    }
}
