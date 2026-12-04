package org.projetweb.projetweb.service.rapport.controles;

import org.projetweb.projetweb.dto.RapportDtos.AnalyseDtos.Ignore;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.service.rapport.LignesRapportService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;

import java.util.List;
import java.util.Map;

/**
 * Un contrôle du rapport, identique à une règle de {@code report-checks.config.ts} (même code, niveau, rubriques
 * et message) et évalué comme {@code evaluate} de {@code report-checks.ts}. Chaque contrôle est un bean Spring,
 * exécuté par {@link ControlesRapportService} dans l'ordre de {@link #ORDRE}.
 */
public interface ControleRapport {

    enum Niveau { BLOQUANT, AVERTISSEMENT }

    /** Ordre des règles dans la configuration du front. */
    List<String> ORDRE = List.of("PAGE_DE_GARDE", "CHAMP_OBLIGATOIRE", "CIN", "PUBLICATION_AUTEUR", "THESE_ENCADRANT",
            "RESUME_LONGUEUR", "RUBRIQUE_VIDE", "LIGNES_SOUMISES", "DOUBLON", "BUDGET_DEPASSE", "BILAN_CHIFFRES",
            "DOCTORAT_DUREE", "DATES_THESE", "VARIATION");

    /** Élément signalé : une ligne ({@code ligne} = identifiant) ou la rubrique / le formulaire ({@code null}). */
    record Element(String libelle, String detail, String ligne) {}

    /**
     * Données d'une année, calculées une fois pour tous les contrôles.
     *
     * @param valeurs   valeurs du récapitulatif de l'année ({@code null} si non calculé)
     * @param precedent valeurs N-1 (campagne précédente clôturée), sinon {@code null}
     * @param suivi     historique et noms des auteurs (dates de soumission) ; peut être {@code null}
     */
    record Contexte(int annee, CampagneRapport campagne, Map<String, List<Source>> lignes, Map<String, Long> valeurs,
                    Map<String, Long> precedent, LignesRapportService.Contexte suivi) {

        public List<Source> toutes(String code) {
            return lignes.getOrDefault(code, List.of());
        }

        /** Lignes qui comptent : tout sauf les rejets (renvoyés en brouillon à leur auteur). */
        public List<Source> vivantes(String code) {
            return toutes(code).stream().filter(s -> !"REJETE".equals(LignesRapportService.etat(s.entite()))).toList();
        }

        public boolean neant(String code) {
            return campagne != null && campagne.estNeant(code);
        }
    }

    /** Résultat d'une règle dans une rubrique : {@code id} = {code}:{section} ; etat ECHEC, REUSSI ou IGNORE. */
    record Resultat(String id, String code, Niveau niveau, String section, String etat, String message,
                    List<Element> elements, Ignore ignore) {
        public boolean echec() {
            return "ECHEC".equals(etat);
        }
    }

    String code();

    Niveau niveau();

    /** Rubriques auxquelles la règle s'applique. */
    List<String> sections();

    /** Éléments signalés dans une rubrique ; liste vide : réussi ; {@code null} : sans objet (données absentes). */
    List<Element> evaluer(String section, Contexte contexte);

    /** Problème constaté pour {@code n} éléments (message de la configuration du front). */
    String message(int n, String section);
}
