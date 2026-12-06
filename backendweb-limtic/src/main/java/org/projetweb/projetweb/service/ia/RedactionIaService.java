package org.projetweb.projetweb.service.ia;

import org.projetweb.projetweb.exception.IaIndisponibleException;
import org.springframework.stereotype.Service;

import java.util.Locale;

/**
 * Aides à la rédaction (espace membres) : l'IA propose un texte que la personne relit et corrige
 * avant de l'enregistrer.
 */
@Service
public class RedactionIaService {

    static final int MAX_TRADUCTION = 6000;

    private final ModeleIa modele;

    public RedactionIaService(ModeleIa modele) {
        this.modele = modele;
    }

    // ── 2. Traduction des résumés ────────────────────────────────────

    /** Traduction fidèle d'un résumé scientifique vers le français (FR) ou l'anglais (EN). */
    public String traduire(String texte, String langue) {
        if (texte == null || texte.isBlank()) throw new IllegalArgumentException("Le texte à traduire est vide.");
        if (texte.length() > MAX_TRADUCTION) {
            throw new IllegalArgumentException("Texte trop long pour une traduction (" + MAX_TRADUCTION + " caractères au plus).");
        }
        String cible = switch (langue == null ? "" : langue.trim().toUpperCase(Locale.ROOT)) {
            case "FR" -> "français";
            case "EN" -> "anglais";
            default -> throw new IllegalArgumentException("Langue cible : FR ou EN.");
        };
        String r = modele.demander("""
                Traduis en %s ce résumé d'article scientifique.
                Règles : traduction fidèle et complète, vocabulaire scientifique exact, aucun ajout,
                aucune explication, aucun commentaire. Réponds uniquement par le texte traduit.

                Texte :
                %s
                """.formatted(cible, texte.trim()));
        String propre = nettoyerTraduction(r);
        if (propre.length() < Math.min(20, texte.trim().length() / 3)) throw new IaIndisponibleException("La traduction proposée est incomplète. Réessayez.");
        return propre;
    }

    /** Retire les phrases d'introduction (« Voici la traduction : ») et les guillemets autour. */
    static String nettoyerTraduction(String r) {
        String s = r.trim().replaceAll("```[a-z]*", "").trim();
        s = s.replaceFirst("(?is)^(voici( la)? traduction[^:\\n]*:|here is the translation[^:\\n]*:|translation\\s*:|traduction\\s*:)\\s*", "");
        if ((s.startsWith("\"") && s.endsWith("\"")) || (s.startsWith("«") && s.endsWith("»"))) s = s.substring(1, s.length() - 1);
        return s.trim();
    }
}
