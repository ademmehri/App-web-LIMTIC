package org.projetweb.projetweb.service.ia;

import com.fasterxml.jackson.databind.JsonNode;
import org.projetweb.projetweb.model.DocumentModel.Document;
import org.projetweb.projetweb.model.DocumentModel.DocumentHistorique;
import org.projetweb.projetweb.model.DocumentModel.DocumentPage;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentPageRepository;
import org.projetweb.projetweb.repository.DocumentRepository.DocumentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Year;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Point 1 : métadonnées d'un document proposées par l'IA à partir de ses premières pages
 * (titre, auteurs séparés, année, DOI, langue, résumés, mots-clés). Au téléversement, seuls les champs
 * restés vides après l'extraction sont complétés ; à la demande, la proposition est renvoyée telle quelle
 * et la personne choisit quoi appliquer. Rien n'est publié sans vérification humaine.
 */
@Service
public class DocumentsIaService {

    private static final Logger log = LoggerFactory.getLogger(DocumentsIaService.class);
    private static final Pattern DOI = Pattern.compile("^10\\.\\d{4,9}/\\S+$");
    private static final int MAX_AUTEURS = 30;

    public record Proposition(String titre, List<String> auteurs, Integer annee, String doi, String langue,
                              String resumeFr, String resumeEn, List<String> motsCles) {}

    private final ModeleIa modele;
    private final DocumentRepository documents;
    private final DocumentPageRepository pages;

    public DocumentsIaService(ModeleIa modele, DocumentRepository documents, DocumentPageRepository pages) {
        this.modele = modele;
        this.documents = documents;
        this.pages = pages;
    }

    /** Proposition de l'IA pour un document dont le texte est extrait (aucune écriture). */
    @Transactional(readOnly = true)
    public Proposition proposer(Long documentId) {
        String debut = premieresPages(documentId);
        if (debut.isBlank()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Le texte de ce document n’est pas encore extrait : l’IA n’a rien à lire.");
        }
        return proposerDepuisTexte(debut);
    }

    public Proposition proposerDepuisTexte(String texte) {
        JsonNode r = modele.demanderJson("""
                Tu lis le début d'un article scientifique (texte extrait d'un PDF, mise en page perdue).
                Extrais ses métadonnées. N'invente rien : si une information est absente, mets null.
                Réponds UNIQUEMENT avec ce JSON :
                {
                  "titre": "titre exact de l'article",
                  "auteurs": ["Prénom Nom", "Prénom Nom"],
                  "annee": "année de publication écrite dans le texte, sinon null",
                  "doi": "DOI écrit dans le texte, sinon null",
                  "langue": "FR ou EN",
                  "resumeFr": "résumé en français tel qu'écrit dans le texte, sinon null",
                  "resumeEn": "abstract en anglais tel qu'écrit dans le texte, sinon null",
                  "motsCles": ["mot-clé 1", "mot-clé 2"]
                }
                Règles pour "auteurs" : une entrée par personne, sans affiliation, sans numéro ni astérisque,
                sans e-mail. Ne recopie pas les noms d'universités ou de laboratoires comme auteurs.

                Texte :
                %s
                """.formatted(texte));
        return verifierDansLeTexte(nettoyer(r), texte);
    }

    /**
     * Le modèle recopie parfois les valeurs d'exemple ou en invente : une année ou un DOI qui n'apparaissent
     * pas dans le texte lu sont écartés.
     */
    static Proposition verifierDansLeTexte(Proposition p, String texte) {
        String source = texte == null ? "" : texte.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
        Integer annee = p.annee() != null && source.contains(String.valueOf(p.annee())) ? p.annee() : null;
        String doi = p.doi() != null && source.contains(p.doi().toLowerCase(Locale.ROOT).replaceAll("\\s+", "")) ? p.doi() : null;
        return new Proposition(p.titre(), p.auteurs(), annee, doi, p.langue(), p.resumeFr(), p.resumeEn(), p.motsCles());
    }

    /**
     * Au téléversement, après l'extraction : complète uniquement les champs vides (le titre s'il vaut encore
     * le nom du fichier). Ne lève jamais d'erreur : sans IA, le document reste tel que l'extraction l'a laissé.
     */
    @Transactional
    public void completerChampsVides(Long documentId) {
        try {
            if (!modele.disponible()) return; // Ollama arrêté : on ne fait pas attendre le traitement
            Document d = documents.findById(documentId).orElse(null);
            if (d == null) return;
            if (!manqueQuelqueChose(d)) return;
            String debut = premieresPages(documentId);
            if (debut.isBlank()) return;
            Proposition p = proposerDepuisTexte(debut);
            List<String> completes = appliquerAuxChampsVides(d, p);
            if (completes.isEmpty()) return;
            DocumentHistorique h = new DocumentHistorique();
            h.setDocument(d);
            h.setEtape("METADONNEES_IA");
            h.setDetails("Champs proposés par l’IA, à vérifier : " + String.join(", ", completes) + ".");
            d.getHistorique().add(h);
            documents.save(d);
        } catch (Exception e) {
            log.info("Pré-remplissage par l’IA ignoré pour le document {} : {}", documentId, e.getMessage());
        }
    }

    static boolean manqueQuelqueChose(Document d) {
        return titreProvisoire(d) || vide(d.getAuteurs()) || d.getAnnee() == null || vide(d.getResumeFr())
                || vide(d.getResumeEn()) || vide(d.getMotsCles()) || vide(d.getDoi());
    }

    /** Applique la proposition aux seuls champs vides ; renvoie les champs complétés. */
    static List<String> appliquerAuxChampsVides(Document d, Proposition p) {
        List<String> faits = new ArrayList<>();
        if (p.titre() != null && titreProvisoire(d)) { d.setTitre(p.titre()); faits.add("titre"); }
        if (!p.auteurs().isEmpty() && vide(d.getAuteurs())) { d.setAuteurs(String.join("; ", p.auteurs())); faits.add("auteurs"); }
        if (p.annee() != null && d.getAnnee() == null) { d.setAnnee(p.annee()); faits.add("année"); }
        if (p.doi() != null && vide(d.getDoi())) { d.setDoi(p.doi()); faits.add("DOI"); }
        if (p.langue() != null && (vide(d.getLangue()) || "INCONNUE".equals(d.getLangue()))) { d.setLangue(p.langue()); faits.add("langue"); }
        if (p.resumeFr() != null && vide(d.getResumeFr())) { d.setResumeFr(p.resumeFr()); faits.add("résumé en français"); }
        if (p.resumeEn() != null && vide(d.getResumeEn())) { d.setResumeEn(p.resumeEn()); faits.add("résumé en anglais"); }
        if (!p.motsCles().isEmpty() && vide(d.getMotsCles())) { d.setMotsCles(String.join("; ", p.motsCles())); faits.add("mots-clés"); }
        return faits;
    }

    /** Titre encore égal au nom du fichier (valeur posée au téléversement). */
    static boolean titreProvisoire(Document d) {
        String t = d.getTitre();
        if (vide(t)) return true;
        String nom = d.getFichiers() == null || d.getFichiers().isEmpty() ? null : d.getFichiers().get(0).getNomOriginal();
        return t.toLowerCase(Locale.ROOT).endsWith(".pdf") || (nom != null && nom.equalsIgnoreCase(t.trim()));
    }

    /** Valeurs de l'IA vérifiées : formats, longueurs, doublons ; ce qui est douteux est écarté. */
    static Proposition nettoyer(JsonNode r) {
        String titre = longueur(ModeleIa.texte(r, "titre"), 5, 255);

        Set<String> auteurs = new LinkedHashSet<>();
        JsonNode a = r.get("auteurs");
        if (a != null && a.isArray()) {
            for (JsonNode x : a) {
                for (String brut : separerAuteurs(x.isObject() ? nomComplet(x) : x.asText(""))) {
                    String nom = nomAuteur(brut);
                    if (nom != null && auteurs.size() < MAX_AUTEURS) auteurs.add(nom);
                }
            }
        }

        Integer annee = null;
        JsonNode an = r.get("annee");
        if (an != null && !an.isNull()) {
            try {
                int v = an.isNumber() ? an.asInt() : Integer.parseInt(an.asText("").replaceAll("\\D", ""));
                if (v >= 1900 && v <= Year.now().getValue() + 1) annee = v;
            } catch (NumberFormatException ignore) {
                // année illisible : écartée
            }
        }

        String doi = ModeleIa.texte(r, "doi");
        if (doi != null) {
            doi = doi.replaceFirst("^(?i)(https?://(dx\\.)?doi\\.org/|doi:\\s*)", "").trim();
            if (!DOI.matcher(doi).matches() || doi.length() > 100) doi = null;
        }

        String langue = ModeleIa.texte(r, "langue");
        langue = langue == null ? null : switch (langue.trim().toUpperCase(Locale.ROOT)) {
            case "FR", "FRANÇAIS", "FRANCAIS", "FRENCH" -> "FR";
            case "EN", "ANGLAIS", "ENGLISH" -> "EN";
            default -> null;
        };

        List<String> motsCles = new ArrayList<>();
        JsonNode m = r.get("motsCles");
        if (m != null && m.isArray()) {
            Set<String> vus = new LinkedHashSet<>();
            for (JsonNode x : m) {
                String k = longueur(x.asText("").replaceAll("[.;]+$", "").trim(), 2, 60);
                if (k != null && !k.equalsIgnoreCase("null") && vus.add(k.toLowerCase(Locale.ROOT)) && motsCles.size() < 10) motsCles.add(k);
            }
        }

        return new Proposition(titre, List.copyOf(auteurs), annee, doi, langue,
                longueur(ModeleIa.texte(r, "resumeFr"), 40, 5000), longueur(ModeleIa.texte(r, "resumeEn"), 40, 5000),
                motsCles);
    }

    /** Un auteur rendu en objet : {"prenom", "nom"}, ou un seul champ portant le nom complet. */
    static String nomComplet(JsonNode x) {
        String prenom = ModeleIa.texte(x, "prenom");
        String nom = ModeleIa.texte(x, "nom");
        if (prenom != null && nom != null) return prenom + " " + nom;
        for (String champ : List.of("nomComplet", "name", "fullName", "auteur")) {
            String v = ModeleIa.texte(x, champ);
            if (v != null) return v;
        }
        return nom != null ? nom : prenom;
    }

    /**
     * Le modèle rend parfois tous les auteurs dans une seule chaîne (« A (LIMTIC), B (LIMTIC) and C ») :
     * découpage sur « ; », « and », « et », « & », puis sur les virgules hors parenthèses, sauf pour
     * un nom inversé « Methlouthi, Karim », qui reste entier.
     */
    static List<String> separerAuteurs(String brut) {
        if (brut == null || brut.isBlank()) return List.of();
        List<String> out = new ArrayList<>();
        for (String bloc : brut.split("\s*;\s*|\s+(?:and|et|&)\s+")) {
            List<String> morceaux = new ArrayList<>();
            StringBuilder cur = new StringBuilder();
            int profondeur = 0;
            for (char c : bloc.toCharArray()) {
                if (c == '(' || c == '[') profondeur++;
                if (c == ')' || c == ']') profondeur = Math.max(0, profondeur - 1);
                if (c == ',' && profondeur == 0) { morceaux.add(cur.toString().trim()); cur.setLength(0); }
                else cur.append(c);
            }
            morceaux.add(cur.toString().trim());
            boolean nomInverse = morceaux.size() == 2 && !morceaux.get(0).contains(" ") && !morceaux.get(1).contains(" ");
            if (nomInverse) out.add(morceaux.get(1) + " " + morceaux.get(0));
            else morceaux.stream().filter(s -> !s.isEmpty()).forEach(out::add);
        }
        return out;
    }

    /** « Karim Methlouthi¹* (LIMTIC) » → « Karim Methlouthi » ; écarte ce qui ne ressemble pas à un nom. */
    static String nomAuteur(String brut) {
        if (brut == null) return null;
        String n = brut.replaceAll("\\([^)]*\\)|\\[[^]]*]", " ")
                .replaceAll("\\S+@\\S+", " ")
                .replaceAll("[0-9*†‡§¹²³⁴⁵⁶⁷⁸⁹⁰,;]", " ")
                .replaceAll("\\s+", " ").trim();
        if (n.length() < 3 || n.length() > 120 || !n.contains(" ")) return null;
        String bas = n.toLowerCase(Locale.ROOT);
        for (String institution : List.of("universit", "laborato", "institut", "school", "faculty", "faculté", "department", "département", "ecole", "école"))
            if (bas.contains(institution)) return null;
        return n;
    }

    private String premieresPages(Long documentId) {
        StringBuilder sb = new StringBuilder();
        for (DocumentPage p : pages.findByDocumentIdOrderByNumeroPageAsc(documentId)) {
            if (p.getNumeroPage() != null && p.getNumeroPage() > 2) break;
            if (p.getContenu() != null) sb.append(p.getContenu()).append('\n');
        }
        return ModeleIa.limiter(sb.toString(), 6000);
    }

    private static String longueur(String s, int min, int max) {
        if (s == null) return null;
        String t = s.trim();
        if (t.length() < min) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static boolean vide(String s) {
        return s == null || s.isBlank();
    }
}
