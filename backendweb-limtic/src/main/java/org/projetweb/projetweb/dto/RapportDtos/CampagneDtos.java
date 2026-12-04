package org.projetweb.projetweb.dto.RapportDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Formats de l'écran « Campagne » (webfront-limtic/src/app/models/report.model.ts). */
public final class CampagneDtos {

    private CampagneDtos() {}

    public record Responsable(@Size(max = 200) String nom, @Size(max = 200) String slug) {}

    public record RubriqueAffectation(@NotNull String code, @Valid Responsable responsable, boolean neant) {}

    public record Relances(boolean actives, List<Integer> joursAvant) {}

    /** PUT /api/report/campaigns/{year}/settings */
    public record Parametres(LocalDate ouverture, LocalDate finSaisie, LocalDate finRevue, LocalDate cloturePrevue,
                             LocalDate arreteBudget, @Valid List<RubriqueAffectation> rubriques, Relances relances) {}

    /** GET /api/report/campaigns (ReportCampaign). */
    public record Campagne(int annee, EtapeCampagne statut, LocalDate ouverture, LocalDate finSaisie,
                           LocalDate arreteBudget, LocalDate finRevue, LocalDate cloturePrevue, LocalDate cloture,
                           boolean verrouillee) {}

    public record Jalon(EtapeCampagne etape, LocalDateTime date, String auteur, String motif, boolean force,
                        String compteRendu) {}

    public record VersionFinale(long id, LocalDateTime date) {}

    /** GET /api/report/campaigns/{year} (ReportCampaignDetail). */
    public record CampagneDetail(int annee, EtapeCampagne statut, LocalDate ouverture, LocalDate finSaisie,
                                 LocalDate arreteBudget, LocalDate finRevue, LocalDate cloturePrevue,
                                 LocalDate cloture, boolean verrouillee, Parametres parametres,
                                 List<Jalon> historique, List<Object> reunions, boolean relancesDisponibles,
                                 VersionFinale versionFinale) {}

    public record CreationRequest(@NotNull @Min(2000) @Max(2100) Integer annee) {}

    /** PATCH …/status : « statut » (nom du front) ou « etape » (alias). */
    public record ChangementEtapeRequest(EtapeCampagne statut, EtapeCampagne etape,
                                         @Size(max = 1000) String motif, Boolean force) {
        public EtapeCampagne cible() {
            return statut != null ? statut : etape;
        }

        public boolean forcer() {
            return Boolean.TRUE.equals(force);
        }
    }

    public record Condition(String key, String label, boolean ok, String detail, boolean imperative) {}

    /** GET …/transition-checks (TransitionCheck) ; mode « toutes » ou « une ». */
    public record Passage(EtapeCampagne from, EtapeCampagne to, String mode, List<Condition> conditions,
                          boolean pret, boolean forcable) {}

    public record RepriseRequest(Boolean apercu) {
        public boolean estApercu() {
            return !Boolean.FALSE.equals(apercu);
        }
    }

    public record ElementRepris(String label, long nombre) {}

    /** POST …/carry-over (CarryOverPreview). */
    public record Reprise(int source, List<ElementRepris> elements, LocalDateTime dejaRepris) {}
}
