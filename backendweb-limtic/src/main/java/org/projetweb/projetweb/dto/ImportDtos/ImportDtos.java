package org.projetweb.projetweb.dto.ImportDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/** Assistant d'import (webfront-limtic/src/app/models/import.model.ts). */
public final class ImportDtos {

    private ImportDtos() {}

    /** Une ligne du fichier, valeurs déjà normalisées (dates AAAA-MM-JJ, listes séparées par « | »). */
    public record LigneImport(int ligne, @NotNull Map<String, String> valeurs) {}

    public record Tableau(@NotNull String type, String feuille, Map<String, String> associations,
                          @NotNull @Size(max = 5000) List<@Valid LigneImport> lignes) {}

    public record LigneIgnoree(String type, int ligne) {}

    /** Corps de POST /api/import/{type}/verification et POST /api/import/{type}. */
    public record ImportRequest(String fichier, boolean mettreAJour, @NotNull @Size(max = 20) List<@Valid Tableau> tableaux,
                                List<LigneIgnoree> lignesIgnorees) {}

    /** niveau : ERREUR ou AVERTISSEMENT. */
    public record Probleme(String type, int ligne, String champ, String valeur, String niveau, String message) {}

    public record Verification(int lignesLues, int pretes, int avertissements, int erreurs, List<Probleme> problemes) {}

    public record Rejet(String type, int ligne, String message) {}

    /** Mot de passe provisoire d'un chercheur créé : renvoyé une seule fois. */
    public record MotDePasse(int ligne, String email, String motDePasse) {}

    /**
     * statutFiches : VALIDE (import par le directeur), SOUMIS (administrateur : un autre doit valider),
     * BROUILLON (soumission refusée, par exemple campagne en préparation).
     * ignorees : lignes écartées par l'utilisateur à la vérification (BUG-09), ni importées ni rejetées par le serveur.
     */
    public record CompteRendu(long importId, int creees, int misesAJour, int rejetees, List<Rejet> rejets,
                              String statutFiches, OffsetDateTime annulableJusqua, List<MotDePasse> motsDePasse,
                              List<LigneIgnoree> ignorees) {}

    /** GET /api/import/taches/{id} : EN_COURS, TERMINEE, ECHEC. */
    public record Tache(String id, String statut, int progression, int traitees, int total, CompteRendu compteRendu,
                        String message) {}

    public record TacheCree(String tacheId) {}
}
