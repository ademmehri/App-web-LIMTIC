package org.projetweb.projetweb.model;

import java.util.List;

/**
 * Contrat que doit respecter chaque formulaire du rapport pour être géré par WorkflowService
 * (soumission, validation, rejet, verrouillage) sans que celui-ci connaisse l'entité.
 * Chaque propriétaire d'entité implémente ces trois méthodes sur ses propres classes.
 */
public interface FormulaireValidable {

    /** Texte affiché dans la liste de suivi « en attente de validation ». */
    String libelleFormulaire();

    /** Champs obligatoires encore vides ; la soumission est refusée tant que la liste n'est pas vide. */
    List<String> champsManquantsFormulaire();

    /** Vrai si ce chercheur peut soumettre l'enregistrement (l'administrateur le peut toujours). */
    boolean estProprietaireFormulaire(Chercheur chercheur);
}
