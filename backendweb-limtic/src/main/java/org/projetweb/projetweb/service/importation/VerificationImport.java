package org.projetweb.projetweb.service.importation;

import org.projetweb.projetweb.dto.ImportDtos.ImportDtos.*;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;

/**
 * Contrôles serveur de l'assistant d'import et passage des champs du front ({@code entity-fields.ts}) aux
 * colonnes de l'import d'Iheb ({@code MembreCsvService}). Contrôles : champs obligatoires, CIN à 8 chiffres,
 * e-mail, dates réelles, doublons dans le fichier et avec la base (même CIN ou même e-mail), encadrants,
 * établissement et axes retrouvés, soutenance postérieure à l'inscription. Fonctions pures (référentiel injecté).
 */
public final class VerificationImport {

    private VerificationImport() {}

    /** Types importés côté serveur (règles d'Iheb), dans l'ordre d'import d'un classeur « rapport ». */
    public static final List<String> TYPES = List.of("chercheurs", "cadres", "doctorants", "masteriens");

    /** Types de l'assistant pas encore pris en charge par le serveur (publications d'Ahmed, événements et projets de Brahim). */
    public static final List<String> NON_PRIS_EN_CHARGE = List.of("publications", "evenements", "projets");

    /** Codes de grade de l'assistant → libellés de la table grade → corps. */
    public static final Map<String, String> GRADES = Map.of(
            "PR", "Professeur d'Enseignement Supérieur", "MC", "Maître de Conférences", "MT", "Maître Technologue",
            "MA", "Maître Assistant", "TE", "Technologue", "AS", "Assistant");

    /** Ce que la vérification doit savoir de la base. */
    public interface Referentiel {
        boolean cinExiste(String cin);

        boolean emailExiste(String email);

        /** Message d'erreur si le chercheur (nom ou e-mail) est introuvable ou ambigu, sinon vide. */
        Optional<String> chercheurInconnu(String valeur);

        boolean etablissementConnu(String valeur);

        boolean axeConnu(String nom);

        boolean gradeConnu(String grade);
    }

    private static final Map<String, List<String>> OBLIGATOIRES = Map.of(
            "chercheurs", List.of("email", "grade", "etablissement", "axes"),
            "doctorants", List.of("cin", "sujet", "directeurs", "etablissement", "dateInscription"),
            "masteriens", List.of("cin", "sujet", "encadrant", "etablissement", "dateInscription"),
            "cadres", List.of("cin", "grade", "etablissement", "dateRecrutement"));

    private static final Set<String> DATES = Set.of("dateInscription", "dateSoutenance", "dateRecrutement");

    public static Verification verifier(ImportRequest r, Referentiel ref) {
        List<Probleme> problemes = new ArrayList<>();
        Map<String, String> cinsVus = new HashMap<>(), emailsVus = new HashMap<>();
        int lues = 0;
        Set<String> enErreur = new HashSet<>(), avecAvertissement = new HashSet<>();
        for (Tableau t : r.tableaux()) {
            for (LigneImport l : t.lignes()) {
                lues++;
                String cle = t.type() + ":" + l.ligne();
                if (ignoree(r, t.type(), l.ligne())) continue;
                List<Probleme> p = verifierLigne(t.type(), l, r.mettreAJour(), ref, cinsVus, emailsVus);
                problemes.addAll(p);
                if (p.stream().anyMatch(x -> x.niveau().equals("ERREUR"))) enErreur.add(cle);
                else if (!p.isEmpty()) avecAvertissement.add(cle);
            }
        }
        return new Verification(lues, lues - enErreur.size(), avecAvertissement.size(), enErreur.size(), problemes);
    }

    static boolean ignoree(ImportRequest r, String type, int ligne) {
        return r.lignesIgnorees() != null && r.lignesIgnorees().stream().anyMatch(x -> x.type().equals(type) && x.ligne() == ligne);
    }

    static List<Probleme> verifierLigne(String type, LigneImport l, boolean mettreAJour, Referentiel ref,
                                        Map<String, String> cinsVus, Map<String, String> emailsVus) {
        List<Probleme> out = new ArrayList<>();
        if (NON_PRIS_EN_CHARGE.contains(type) || !TYPES.contains(type)) {
            out.add(erreur(type, l, "type", type, "Import des " + type + " pas encore pris en charge par le serveur."));
            return out;
        }
        Map<String, String> v = identite(l.valeurs());
        if (vide(v.get("nom"))) out.add(erreur(type, l, "nom", "", "Nom manquant."));
        if (vide(v.get("prenom"))) out.add(erreur(type, l, "prenom", "", "Prénom manquant."));
        for (String champ : OBLIGATOIRES.get(type)) {
            if (vide(v.get(champ))) out.add(erreur(type, l, champ, "", "Champ obligatoire manquant : " + champ + "."));
        }
        String cin = v.get("cin");
        if (!vide(cin)) {
            if (!cin.trim().matches("\\d{8}")) out.add(erreur(type, l, "cin", cin, "CIN invalide : 8 chiffres attendus."));
            else {
                String autre = cinsVus.putIfAbsent(cin.trim(), type + " ligne " + l.ligne());
                if (autre != null) out.add(erreur(type, l, "cin", cin, "CIN en double dans le fichier (" + autre + ")."));
                else if (ref.cinExiste(cin.trim())) out.add(doublon(type, l, "cin", cin, "CIN déjà présent dans la base", mettreAJour));
            }
        }
        String email = v.get("email");
        if (!vide(email)) {
            if (!email.trim().matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) out.add(erreur(type, l, "email", email, "Adresse e-mail invalide."));
            else {
                String autre = emailsVus.putIfAbsent(email.trim().toLowerCase(Locale.ROOT), type + " ligne " + l.ligne());
                if (autre != null) out.add(erreur(type, l, "email", email, "E-mail en double dans le fichier (" + autre + ")."));
                else if (type.equals("chercheurs") && ref.emailExiste(email.trim())) {
                    out.add(doublon(type, l, "email", email, "E-mail déjà utilisé par un compte", mettreAJour));
                }
            }
        }
        Map<String, LocalDate> dates = new HashMap<>();
        for (String champ : DATES) {
            String d = v.get(champ);
            if (vide(d)) continue;
            try {
                dates.put(champ, LocalDate.parse(d.trim()));
            } catch (DateTimeParseException e) {
                out.add(erreur(type, l, champ, d, "Date invalide : " + d + " (AAAA-MM-JJ attendu, date réelle)."));
            }
        }
        if (dates.containsKey("dateInscription") && dates.containsKey("dateSoutenance")
                && dates.get("dateSoutenance").isBefore(dates.get("dateInscription"))) {
            out.add(erreur(type, l, "dateSoutenance", v.get("dateSoutenance"), "La soutenance précède l'inscription."));
        }
        for (String champ : List.of("directeurs", "encadrant", "coEncadrants")) {
            for (String p : liste(v.get(champ))) {
                ref.chercheurInconnu(p).ifPresent(m -> out.add(erreur(type, l, champ, p,
                        champ.equals("directeurs") ? "Directeur introuvable : " + m : "Encadrant introuvable : " + m)));
            }
        }
        if (!vide(v.get("etablissement")) && !ref.etablissementConnu(v.get("etablissement"))) {
            out.add(erreur(type, l, "etablissement", v.get("etablissement"),
                    "Établissement introuvable : créez-le dans Administration › Établissements ou corrigez le nom."));
        }
        for (String champ : List.of("axe", "axes")) {
            for (String a : liste(v.get(champ))) {
                if (!ref.axeConnu(a)) out.add(erreur(type, l, champ, a, "Axe de recherche introuvable : " + a + "."));
            }
        }
        if (type.equals("chercheurs") && !vide(v.get("grade")) && !ref.gradeConnu(grade(v.get("grade")))) {
            out.add(avertissement(type, l, "grade", v.get("grade"),
                    "Grade absent de la table grade → corps : le corps ne sera pas calculé."));
        }
        if (type.equals("doctorants") && !vide(v.get("coEncadrants"))) {
            out.add(avertissement(type, l, "coEncadrants", v.get("coEncadrants"),
                    "Les co-encadrants de thèse ne sont pas encore enregistrés sur la fiche doctorant."));
        }
        return out;
    }

    /** Valeurs d'une ligne au format de l'import d'Iheb ({@code MembreCsvService}). */
    public static Map<String, String> versIheb(String type, Map<String, String> valeurs) {
        Map<String, String> v = identite(valeurs);
        Map<String, String> m = new LinkedHashMap<>();
        m.put("nom", v.get("nom"));
        m.put("prenom", v.get("prenom"));
        m.put("cin", v.get("cin"));
        m.put("etablissement", v.get("etablissement"));
        boolean soutenu = !vide(v.get("dateSoutenance"));
        switch (type) {
            case "chercheurs" -> {
                m.put("email", v.get("email"));
                m.put("telephone", v.get("telephone"));
                m.put("institution", v.get("etablissement"));
                m.put("axes", v.get("axes"));
                m.put("grade", grade(v.get("grade")));
                m.put("bureau", v.get("bureau"));
                m.put("orcid", v.get("orcid"));
            }
            case "doctorants" -> {
                m.put("sujetThese", v.get("sujet"));
                m.put("directeurs", v.get("directeurs"));
                m.put("dateInscription", v.get("dateInscription"));
                m.put("statut", soutenu ? "SOUTENU" : "EN_COURS");
                m.put("dateSoutenance", v.get("dateSoutenance"));
                m.put("mention", v.get("mention"));
                m.put("axe", v.get("axe"));
            }
            case "masteriens" -> {
                m.put("sujetMemoire", v.get("sujet"));
                List<String> enc = new ArrayList<>(liste(v.get("encadrant")));
                enc.addAll(liste(v.get("coEncadrants")));
                m.put("encadrants", String.join("|", enc));
                m.put("promotion", v.get("promotion"));
                m.put("anneePremiereInscription", vide(v.get("dateInscription")) ? null : v.get("dateInscription").substring(0, 4));
                m.put("statut", soutenu ? "DIPLOME" : "EN_COURS");
                m.put("dateSoutenance", v.get("dateSoutenance"));
                m.put("axe", v.get("axe"));
            }
            case "cadres" -> {
                m.put("grade", v.get("grade"));
                m.put("dateEntree", v.get("dateRecrutement"));
            }
            default -> throw new IllegalArgumentException("Type non pris en charge : " + type);
        }
        m.values().removeIf(Objects::isNull);
        return m;
    }

    /** « Nom complet » découpé en prénom (premier mot) et nom (le reste) si nom et prénom manquent. */
    static Map<String, String> identite(Map<String, String> valeurs) {
        Map<String, String> v = new HashMap<>();
        valeurs.forEach((k, x) -> v.put(k, x == null ? null : x.trim()));
        if (vide(v.get("nom")) && vide(v.get("prenom")) && !vide(v.get("nomComplet"))) {
            String[] p = v.get("nomComplet").trim().split("\\s+", 2);
            v.put("prenom", p[0]);
            v.put("nom", p.length > 1 ? p[1] : "");
        }
        if (v.get("cin") != null) v.put("cin", v.get("cin").replaceAll("\\s", ""));
        return v;
    }

    static String grade(String g) {
        if (g == null) return null;
        return GRADES.getOrDefault(g.trim().toUpperCase(Locale.ROOT), g.trim());
    }

    static List<String> liste(String v) {
        if (vide(v)) return List.of();
        return Arrays.stream(v.split("\\|")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    private static Probleme doublon(String type, LigneImport l, String champ, String valeur, String message, boolean maj) {
        return maj ? avertissement(type, l, champ, valeur, message + " : la mise à jour des fiches existantes n'est pas "
                + "encore prise en charge, la ligne sera ignorée.") : erreur(type, l, champ, valeur, message + ".");
    }

    private static Probleme erreur(String type, LigneImport l, String champ, String valeur, String message) {
        return new Probleme(type, l.ligne(), champ, valeur, "ERREUR", message);
    }

    private static Probleme avertissement(String type, LigneImport l, String champ, String valeur, String message) {
        return new Probleme(type, l.ligne(), champ, valeur, "AVERTISSEMENT", message);
    }

    private static boolean vide(String s) {
        return s == null || s.isBlank();
    }
}
