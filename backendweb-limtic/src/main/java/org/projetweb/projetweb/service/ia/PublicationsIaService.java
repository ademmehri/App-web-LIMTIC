package org.projetweb.projetweb.service.ia;

import com.fasterxml.jackson.databind.JsonNode;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Year;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Point 5 : aides de l'assistant « Nouvelle publication » : référence collée décomposée en champs,
 * axes de recherche suggérés, publications déjà en ligne qui lui ressemblent.
 */
@Service
public class PublicationsIaService {

    static final int MAX_REFERENCE = 2000;
    /** Proximité à partir de laquelle une publication est signalée comme ressemblante. */
    static final double SEUIL_PROCHE = 0.80;
    private static final Pattern DOI = Pattern.compile("^10\\.\\d{4,9}/\\S+$");
    private static final Set<String> TYPES = Arrays.stream(Publication.TypePublication.values()).map(Enum::name)
            .collect(java.util.stream.Collectors.toSet());

    public record AuteurPropose(String prenom, String nom) {}
    public record Reference(String type, String titre, List<AuteurPropose> auteurs, Integer annee, String revue,
                            String conference, String ouvrage, String editeur, String volume, String numero,
                            String pages, String doi, String isbn) {}
    public record AxePropose(Long id, String nom) {}
    public record PublicationProche(Long id, String titre, Integer annee, double similarite) {}

    private final ModeleIa modele;
    private final DomaineRepository domaines;
    private final ConnaissancesIaService connaissances;

    public PublicationsIaService(ModeleIa modele, DomaineRepository domaines, ConnaissancesIaService connaissances) {
        this.modele = modele;
        this.domaines = domaines;
        this.connaissances = connaissances;
    }

    // ── Référence collée (APA, IEEE, BibTeX…) ─────────────────────────

    public Reference decomposer(String texte) {
        if (texte == null || texte.isBlank()) throw new IllegalArgumentException("Collez une référence bibliographique.");
        if (texte.length() > MAX_REFERENCE) throw new IllegalArgumentException("Référence trop longue (" + MAX_REFERENCE + " caractères au plus).");
        JsonNode r = modele.demanderJson("""
                Décompose cette référence bibliographique (format APA, IEEE, Vancouver ou BibTeX) en champs.
                N'invente rien : un champ absent vaut null.
                "type" vaut exactement l'un de : REVUE, CONFERENCE_INTERNATIONALE, CONFERENCE_NATIONALE, CHAPITRE, OUVRAGE, RAPPORT_TECHNIQUE.
                Réponds UNIQUEMENT avec ce JSON :
                {"type": "...", "titre": "...", "auteurs": [{"prenom": "...", "nom": "..."}], "annee": 2024,
                 "revue": null, "conference": null, "ouvrage": null, "editeur": null,
                 "volume": null, "numero": null, "pages": null, "doi": null, "isbn": null}

                Référence :
                %s
                """.formatted(texte.trim()));
        return nettoyerReference(r);
    }

    static Reference nettoyerReference(JsonNode r) {
        String type = ModeleIa.texte(r, "type");
        type = type != null && TYPES.contains(type.trim().toUpperCase(Locale.ROOT)) ? type.trim().toUpperCase(Locale.ROOT) : null;

        List<AuteurPropose> auteurs = new ArrayList<>();
        JsonNode a = r.get("auteurs");
        if (a != null && a.isArray()) {
            for (JsonNode x : a) {
                String prenom = court(x.isObject() ? ModeleIa.texte(x, "prenom") : null, 80);
                String nom = court(x.isObject() ? ModeleIa.texte(x, "nom") : x.asText(null), 80);
                if (nom == null && prenom == null) continue;
                if (nom == null) { nom = prenom; prenom = ""; }
                if (auteurs.size() < 30) auteurs.add(new AuteurPropose(prenom == null ? "" : prenom.replaceAll("[0-9*]", "").trim(), nom.replaceAll("[0-9*]", "").trim()));
            }
        }

        Integer annee = null;
        JsonNode an = r.get("annee");
        if (an != null && !an.isNull()) {
            String v = an.asText("").replaceAll("\\D", "");
            if (v.length() == 4) {
                int n = Integer.parseInt(v);
                if (n >= 1900 && n <= Year.now().getValue() + 1) annee = n;
            }
        }

        String doi = ModeleIa.texte(r, "doi");
        if (doi != null) {
            doi = doi.replaceFirst("^(?i)(https?://(dx\\.)?doi\\.org/|doi:\\s*)", "").trim();
            if (!DOI.matcher(doi).matches()) doi = null;
        }

        return new Reference(type, court(ModeleIa.texte(r, "titre"), 500), auteurs, annee,
                court(ModeleIa.texte(r, "revue"), 255), court(ModeleIa.texte(r, "conference"), 255),
                court(ModeleIa.texte(r, "ouvrage"), 255), court(ModeleIa.texte(r, "editeur"), 255),
                court(ModeleIa.texte(r, "volume"), 30), court(ModeleIa.texte(r, "numero"), 30),
                court(ModeleIa.texte(r, "pages"), 30), doi, court(ModeleIa.texte(r, "isbn"), 30));
    }

    // ── Axes de recherche suggérés ────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AxePropose> axes(String titre, String resume) {
        if ((titre == null || titre.isBlank()) && (resume == null || resume.isBlank())) {
            throw new IllegalArgumentException("Renseignez au moins le titre ou le résumé.");
        }
        List<Domaine> tous = domaines.findAll();
        if (tous.isEmpty()) return List.of();
        StringBuilder liste = new StringBuilder();
        for (Domaine d : tous) {
            String desc = d.getDescriptionPourClassement() != null && !d.getDescriptionPourClassement().isBlank()
                    ? d.getDescriptionPourClassement() : d.getDescription();
            liste.append("- id ").append(d.getId()).append(" : ").append(d.getNom());
            if (desc != null && !desc.isBlank()) liste.append(" (").append(ModeleIa.limiter(desc, 200)).append(')');
            liste.append('\n');
        }
        JsonNode r = modele.demanderJson("""
                Voici les axes de recherche d'un laboratoire :
                %s
                Choisis le ou les axes (2 au plus) auxquels se rattache cette publication. Si aucun ne convient, liste vide.
                Réponds UNIQUEMENT avec ce JSON : {"axes": [id, id]}

                Titre : %s
                Résumé : %s
                """.formatted(liste, ModeleIa.limiter(titre, 300), ModeleIa.limiter(resume, 1500)));
        Map<Long, Domaine> parId = new HashMap<>();
        tous.forEach(d -> parId.put(d.getId(), d));
        List<AxePropose> out = new ArrayList<>();
        JsonNode ids = r.isArray() ? r : r.get("axes");
        if (ids != null && ids.isArray()) {
            for (JsonNode x : ids) {
                long id = x.isObject() ? x.path("id").asLong(-1) : x.asLong(-1);
                Domaine d = parId.get(id);
                if (d != null && out.stream().noneMatch(o -> o.id().equals(id)) && out.size() < 2) out.add(new AxePropose(d.getId(), d.getNom()));
            }
        }
        return out;
    }

    // ── Publications déjà en ligne qui ressemblent ────────────────────

    @Transactional(readOnly = true)
    public List<PublicationProche> proches(String titre, String resume, Long exclure) {
        String texte = ((titre == null ? "" : titre) + " " + (resume == null ? "" : resume)).trim();
        if (texte.length() < 10) return List.of();
        return connaissances.proches(ModeleIa.limiter(texte, 2000), 5).stream()
                .filter(p -> !p.publication().getId().equals(exclure) && p.similarite() >= SEUIL_PROCHE)
                .map(p -> new PublicationProche(p.publication().getId(), p.publication().getTitre(),
                        p.publication().getAnneePublication() == 0 ? null : p.publication().getAnneePublication(),
                        Math.round(p.similarite() * 100) / 100.0))
                .limit(3)
                .toList();
    }

    private static String court(String s, int max) {
        if (s == null) return null;
        String t = s.replaceAll("\\s+", " ").trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}
