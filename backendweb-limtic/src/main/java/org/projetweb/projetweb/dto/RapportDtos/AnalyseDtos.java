package org.projetweb.projetweb.dto.RapportDtos;

import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Récapitulatif et contrôles (Y-20 ; ReportSummaryDetail et ReportChecksDetail de report.model.ts). */
public final class AnalyseDtos {

    private AnalyseDtos() {}

    public record ElementCompte(String ligne, String libelle) {}

    /**
     * Ligne du récapitulatif (SummaryLineDetail), avec l'intitulé, la rubrique source et la règle de calcul.
     * {@code valeur} nulle : source indisponible (« — »).
     */
    public record LigneRecap(String code, String partie, String intitule, String cle, String section, String regle,
                             Long valeur, Long precedent, List<ElementCompte> elements) {}

    /** GET /api/report/{year}/summary : format ReportSummary (Y-17) enrichi du détail (Y-20). */
    public record Recapitulatif(int annee, String source, LocalDateTime calculeLe, Map<String, Long> valeurs,
                                Map<String, Long> precedent, List<LigneRecap> lignes, List<Object> axes) {}

    public record Correspondances(List<String> indexationsImpactees, List<GradeCorps> gradesCorps) {}

    public record GradeCorps(String grade, String corps) {}

    /** PUT /api/report/correspondances (le grade → corps se règle sur /api/admin/grade-corps). */
    public record CorrespondancesRequest(@Size(max = 30) List<@Size(min = 1, max = 100) String> indexationsImpactees) {}

    public record ElementControle(String libelle, String detail, String ligne) {}

    public record Ignore(String motif, String par, LocalDateTime le) {}

    /** CheckResult : etat ECHEC, REUSSI ou IGNORE ; message vide si réussi. */
    public record ResultatControle(String id, String code, String niveau, String section, String etat, String message,
                                   List<ElementControle> elements, Ignore ignore) {}

    /**
     * GET /api/report/{year}/checks, /checks/details et POST /checks/run : ReportChecksDetail, avec les compteurs
     * de ReportChecks ({@code bloquants}, {@code avertissements} : contrôles en échec non ignorés).
     */
    public record DetailControles(int annee, LocalDateTime executeLe, long bloquants, long avertissements,
                                  long reussis, long ignores, List<ResultatControle> resultats) {}

    /** PATCH …/checks/{id}/ignore : motif de 10 caractères au moins ; {@code null} rétablit l'avertissement. */
    public record IgnoreRequest(@Size(max = 500) String motif) {}
}
