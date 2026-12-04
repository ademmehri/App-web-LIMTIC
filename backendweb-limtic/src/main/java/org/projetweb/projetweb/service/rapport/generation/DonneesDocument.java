package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.service.rapport.Rubriques.Colonne;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Contenu figé d'un rapport, lu par les générateurs Word, Excel et PDF et par l'aperçu : seules les lignes
 * validées (VALIDE, VERROUILLE) y figurent, le CIN est déjà masqué ou en clair selon l'option choisie.
 * Même structure que {@code buildDocument} de {@code report-document.ts} : page de garde (F1), rubriques F2 à
 * F18 numérotées 2 à 18, « Néant » pour une rubrique vide, tableau récapitulatif (19).
 */
public record DonneesDocument(int annee, boolean finale, boolean avecCin, LocalDateTime genereLe, String auteur,
                              Map<String, String> identite, Resume resume, List<Rubrique> rubriques,
                              List<LigneBudget> budget, List<PartieRecap> recapitulatif) {

    public static final String FILIGRANE = "PROVISOIRE – NON VALIDÉ";

    public record Resume(String historique, String thematiques, String bilan) {}

    /** Une rubrique du document : {@code lignes} = cellules par clé de colonne, dans l'ordre des colonnes. */
    public record Rubrique(String code, String numero, String titre, boolean neant, List<Colonne> colonnes,
                           List<Map<String, String>> lignes) {
        public boolean vide() {
            return neant || lignes.isEmpty();
        }
    }

    public record LigneBudget(String rubrique, BigDecimal alloue, BigDecimal engage, BigDecimal reliquat) {}

    public record LigneRecap(String code, String intitule, Long valeur, Long precedent) {}

    public record PartieRecap(String libelle, List<LigneRecap> lignes) {}

    /** Numéro du tableau récapitulatif (après F18). */
    public String numeroRecapitulatif() {
        return "19";
    }

    public String titre() {
        return "Rapport d’activité " + annee;
    }

    public String nature() {
        return finale ? "Version finale" : "Version provisoire";
    }

    public Rubrique rubrique(String code) {
        return rubriques.stream().filter(r -> r.code().equals(code)).findFirst().orElse(null);
    }
}
