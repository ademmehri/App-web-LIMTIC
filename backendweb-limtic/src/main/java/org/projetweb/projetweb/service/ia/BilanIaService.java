package org.projetweb.projetweb.service.ia;

import org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Point 4 : premier jet du « Bilan de l'année » (F2) à partir des chiffres du récapitulatif.
 * L'IA ne reçoit que ces chiffres ; chaque nombre du texte proposé est ensuite comparé au récapitulatif
 * et tout écart est signalé. Le texte n'est pas enregistré : la direction le relit et le corrige.
 */
@Service
public class BilanIaService {

    /** Limite du formulaire F2 pour chaque partie du résumé. */
    static final int LIMITE = 500;
    private static final Pattern NOMBRE = Pattern.compile("(?<![\\d.,])\\d{1,6}(?![\\d.,]\\d)");

    public record ChiffreCite(String indicateur, String intitule, long valeur) {}
    public record Bilan(String texte, List<ChiffreCite> chiffres, List<String> alertes) {}

    private final ModeleIa modele;
    private final RecapitulatifService recapitulatif;

    public BilanIaService(ModeleIa modele, RecapitulatifService recapitulatif) {
        this.modele = modele;
        this.recapitulatif = recapitulatif;
    }

    public Bilan proposer(int annee) {
        Map<String, Long> valeurs = recapitulatif.recapitulatif(annee).valeurs();
        List<ChiffreCite> chiffres = new ArrayList<>();
        for (LignesRecapitulatif.Ligne l : LignesRecapitulatif.TOUTES) {
            Long v = valeurs == null ? null : valeurs.get(l.cle());
            if (v != null && v > 0) chiffres.add(new ChiffreCite(l.cle(), l.intitule(), v));
        }
        if (chiffres.isEmpty()) {
            throw new IllegalArgumentException("Le récapitulatif " + annee + " ne contient encore aucun chiffre : "
                    + "saisissez les formulaires avant de demander un premier jet.");
        }
        StringBuilder liste = new StringBuilder();
        chiffres.forEach(c -> liste.append("- ").append(c.intitule()).append(" : ").append(c.valeur()).append('\n'));

        String texte = modele.demander("""
                Rédige en français le bilan de l'année %d du laboratoire de recherche LIMTIC pour son rapport d'activité.
                Contraintes strictes :
                - 2 à 4 phrases, 450 caractères au maximum ;
                - utilise UNIQUEMENT les chiffres ci-dessous, tels quels : n'en invente aucun, n'en calcule aucun
                  (pas de total, pas de pourcentage, pas de comparaison avec une autre année) ;
                - ton factuel et sobre, sans superlatif ;
                - réponds seulement par le texte du bilan, sans titre ni introduction.

                Chiffres de l'année %d :
                %s""".formatted(annee, annee, liste));
        return verifier(nettoyer(texte), annee, chiffres);
    }

    /** Signale les nombres absents du récapitulatif et coupe le texte à la limite du formulaire. */
    static Bilan verifier(String texte, int annee, List<ChiffreCite> chiffres) {
        List<String> alertes = new ArrayList<>();
        Set<Long> autorises = new HashSet<>();
        chiffres.forEach(c -> autorises.add(c.valeur()));
        Set<String> deja = new LinkedHashSet<>();
        Matcher m = NOMBRE.matcher(texte);
        while (m.find()) {
            long n = Long.parseLong(m.group());
            if (n == annee || n == annee - 1 || n == annee + 1 || autorises.contains(n)) continue;
            if (deja.add(m.group())) alertes.add("Le nombre « " + m.group() + " » ne figure pas dans le récapitulatif : vérifiez-le ou retirez-le.");
        }
        String t = texte;
        if (t.length() > LIMITE) {
            int fin = Math.max(t.lastIndexOf(". ", LIMITE - 1), t.lastIndexOf(".", LIMITE - 1));
            t = fin > 100 ? t.substring(0, fin + 1) : t.substring(0, LIMITE);
            alertes.add("Le texte proposé dépassait " + LIMITE + " caractères : il a été raccourci.");
        }
        return new Bilan(t.trim(), chiffres, alertes);
    }

    static String nettoyer(String r) {
        String s = r.replaceAll("```[a-z]*", "").trim();
        s = s.replaceFirst("(?is)^(voici( le| un)? (premier jet du )?bilan[^:\\n]*:|bilan( de l'année \\d{4})?\\s*:)\\s*", "");
        if (s.startsWith("\"") && s.endsWith("\"")) s = s.substring(1, s.length() - 1);
        return s.replaceAll("\\s*\\n\\s*", " ").replaceAll("\\s{2,}", " ").trim();
    }
}
