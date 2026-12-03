package org.projetweb.projetweb.service;

import org.projetweb.projetweb.dto.PublicationDtos.AuteurResponse;
import org.projetweb.projetweb.model.AuteurPublication;
import org.projetweb.projetweb.model.Publication;

import java.text.Normalizer;
import java.util.*;

/**
 * H-07 : export BibTeX. Fonctions pures (aucun accès base) : à appeler dans une transaction
 * ouverte, car les auteurs et venues de la publication sont chargés paresseusement.
 *
 * <p>Correspondance : article de journal -> @article, conférences -> @inproceedings,
 * chapitre -> @incollection, rapport technique -> @techreport.
 */
public final class BibtexFormatter {

    private static final String INSTITUTION = "LIMTIC, ISI, Université de Tunis El Manar";

    private BibtexFormatter() {
    }

    public static String formater(List<Publication> publications) {
        Set<String> clesUtilisees = new HashSet<>();
        StringBuilder sb = new StringBuilder();
        for (Publication p : publications) {
            sb.append(entree(p, cleUnique(p, clesUtilisees))).append("\n");
        }
        return sb.toString();
    }

    static String entree(Publication p, String cle) {
        String type;
        switch (p.typeEffectif()) {
            case ARTICLE_JOURNAL -> type = "article";
            case CONF_INTERNATIONALE, CONF_NATIONALE -> type = "inproceedings";
            case CHAPITRE -> type = "incollection";
            default -> type = "techreport";
        }

        Map<String, String> champs = new LinkedHashMap<>();
        String auteurs = auteurs(p);
        if (!auteurs.isEmpty()) champs.put("author", echapper(auteurs));
        champs.put("title", echapper(p.getTitre()));
        champs.put("year", String.valueOf(p.getAnneePublication()));

        switch (type) {
            case "article" -> {
                if (p.getJournal() != null) champs.put("journal", echapper(p.getJournal().getNom()));
                ajouter(champs, "volume", p.getVolume());
                ajouter(champs, "number", p.getNumero());
                if (notBlank(p.getPages())) champs.put("pages", echapper(p.getPages().replace("--", "-").replace("-", "--")));
                if (p.getJournal() != null) ajouter(champs, "issn", p.getJournal().getIssn());
                ajouter(champs, "publisher", p.getJournal() != null ? p.getJournal().getEditeur() : null);
            }
            case "inproceedings" -> {
                if (p.getConference() != null) champs.put("booktitle", echapper(p.getConference().getNom()));
                String adresse = joindre(", ", p.getLieu(), p.getPays());
                if (!adresse.isEmpty()) champs.put("address", echapper(adresse));
                if (notBlank(p.getPages())) champs.put("pages", echapper(p.getPages().replace("--", "-").replace("-", "--")));
            }
            case "incollection" -> {
                ajouter(champs, "publisher", p.getEditeur());
                ajouter(champs, "edition", p.getEdition());
                if (notBlank(p.getPages())) champs.put("pages", echapper(p.getPages().replace("--", "-").replace("-", "--")));
            }
            default -> champs.put("institution", echapper(INSTITUTION));
        }

        if (notBlank(p.getIsbn())) champs.put("isbn", brut(p.getIsbn()));
        if (notBlank(p.getDoi())) champs.put("doi", brut(p.getDoi()));
        if (!p.getMotsCles().isEmpty()) champs.put("keywords", echapper(String.join(", ", p.getMotsCles())));
        if (notBlank(p.getResume())) champs.put("abstract", echapper(p.getResume()));

        StringBuilder sb = new StringBuilder("@").append(type).append('{').append(cle);
        for (Map.Entry<String, String> e : champs.entrySet()) {
            sb.append(",\n  ").append(e.getKey()).append(" = {").append(e.getValue()).append('}');
        }
        return sb.append("\n}\n").toString();
    }

    /** « Nom, Prénom and Nom2, Prénom2 » dans l'ordre des auteurs. */
    static String auteurs(Publication p) {
        List<String> noms = new ArrayList<>();
        for (AuteurPublication a : p.getAuteurs()) {
            AuteurResponse r = PublicationMapper.versAuteurResponse(a);
            String nom = r.getNom() == null ? "" : r.getNom().trim();
            String prenom = r.getPrenom() == null ? "" : r.getPrenom().trim();
            if (nom.isEmpty() && prenom.isEmpty()) continue;
            noms.add(prenom.isEmpty() ? nom : nom + ", " + prenom);
        }
        return String.join(" and ", noms);
    }

    /** Clé de citation : NomDuPremierAuteur + année + premier mot significatif du titre, unique dans l'export. */
    static String cleUnique(Publication p, Set<String> utilisees) {
        String base = cleBase(p);
        if (utilisees.add(base)) {
            return base;
        }
        for (char suffixe = 'a'; suffixe <= 'z'; suffixe++) {
            String cle = base + suffixe;
            if (utilisees.add(cle)) {
                return cle;
            }
        }
        String cle = base + "_" + p.getId();
        utilisees.add(cle);
        return cle;
    }

    private static String cleBase(Publication p) {
        String auteur = "";
        if (!p.getAuteurs().isEmpty()) {
            AuteurResponse r = PublicationMapper.versAuteurResponse(p.getAuteurs().get(0));
            auteur = ascii(r.getNom()).replace(" ", "");
        }
        String mot = "";
        if (p.getTitre() != null) {
            for (String m : ascii(p.getTitre().replaceAll("[^\\p{L}\\p{N}]+", " ")).split("\\s+")) {
                // premier mot de plus de 3 lettres, hors mots vides courants
                if (m.length() > 3 && !MOTS_VIDES.contains(m.toLowerCase(Locale.ROOT))) {
                    mot = m.toLowerCase(Locale.ROOT);
                    break;
                }
            }
        }
        String cle = auteur + p.getAnneePublication() + mot;
        return cle.isEmpty() ? "pub" + p.getId() : cle;
    }

    private static final Set<String> MOTS_VIDES = Set.of(
            "with", "from", "this", "that", "their", "using", "based", "dans", "pour", "avec", "sont", "une");

    /** Supprime accents et caractères non alphanumériques. */
    private static String ascii(String s) {
        if (s == null) return "";
        String n = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return n.replaceAll("[^A-Za-z0-9 ]", "");
    }

    /** Échappe les caractères spéciaux de BibTeX/LaTeX ; les retours à la ligne deviennent des espaces. */
    static String echapper(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length() + 8);
        for (char c : s.toCharArray()) {
            switch (c) {
                case '\\' -> b.append("\\textbackslash{}");
                case '{' -> b.append("\\{");
                case '}' -> b.append("\\}");
                case '&' -> b.append("\\&");
                case '%' -> b.append("\\%");
                case '$' -> b.append("\\$");
                case '#' -> b.append("\\#");
                case '_' -> b.append("\\_");
                case '~' -> b.append("\\textasciitilde{}");
                case '^' -> b.append("\\textasciicircum{}");
                case '\n', '\r', '\t' -> b.append(' ');
                default -> b.append(c);
            }
        }
        return b.toString().replaceAll(" {2,}", " ").trim();
    }

    /** Valeur laissée telle quelle (DOI, ISBN) : seules les accolades, qui casseraient l'entrée, sont retirées. */
    private static String brut(String s) {
        return s.replace("{", "").replace("}", "").trim();
    }

    private static void ajouter(Map<String, String> champs, String nom, String valeur) {
        if (notBlank(valeur)) champs.put(nom, echapper(valeur));
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String joindre(String sep, String... parts) {
        StringJoiner j = new StringJoiner(sep);
        for (String p : parts) if (notBlank(p)) j.add(p.trim());
        return j.toString();
    }
}
