package org.projetweb.projetweb.dto.RapportDtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Responsable;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Rubriques, lignes, validation et suivi (webfront-limtic/src/app/models/report.model.ts). */
public final class LigneDtos {

    private LigneDtos() {}

    /** GET /api/report/{year}/progress et /sections (SectionProgress). */
    public record Progression(String code, long total, long validees, long soumises, long brouillons, long rejetees,
                              boolean neant, Responsable responsable, long mesLignes, LocalDateTime miseAJour) {}

    public record ProgressionRapport(int annee, List<Progression> sections) {}

    public record Origine(String ecran, String route, Object id) {}

    public record PieceJointe(String nom, String url) {}

    /** GET …/sections/{code}/records (SectionRow). États : BROUILLON, SOUMIS, VALIDE, VERROUILLE, REJETE. */
    public record Ligne(String id, String code, String intitule, Map<String, String> cellules,
                        Map<String, String> valeurs, String etat, String auteur, LocalDateTime creeLe,
                        LocalDateTime soumisLe, String validePar, LocalDateTime valideLe, String motif,
                        boolean mienne, Origine origine, PieceJointe pieceJointe, int annee) {}

    public record Personne(String nom, String photoUrl) {}

    /** GET …/records (ReportRecord). */
    public record Enregistrement(String id, String section, String intitule, Personne personne, String axe,
                                 String auteur, String etat, LocalDateTime creeLe, LocalDateTime soumisLe,
                                 LocalDateTime valideLe, String motif, boolean mienne, String validePar,
                                 PieceJointe pieceJointe) {}

    public record Page<T>(List<T> items, long total, int page, int size) {}

    /** GET …/records/{id}/history (RecordEvent) : CREE, MODIFIE, SOUMIS, BROUILLON, VALIDE, REJETE, VERROUILLE. */
    public record Evenement(String etat, LocalDateTime date, String auteur, String motif) {}

    public record DetailLigne(Ligne row, List<Evenement> historique, String doublon) {}

    /** PATCH …/records/{id}/status : BROUILLON (retrait), SOUMIS, VALIDE ou REJETE. */
    public record ChangementEtatRequest(@NotBlank String etat, @Size(max = 500) String motif) {}

    public record LotRequest(@NotEmpty @Size(max = 500) List<String> ids, @NotBlank String etat,
                             @Size(max = 500) String motif) {}

    public record ErreurLot(String id, String message) {}

    public record LotResultat(int traites, List<ErreurLot> erreurs) {}

    /** PATCH …/sections/{code} */
    public record NeantRequest(Boolean neant, @Size(max = 500) String motif) {}

    /** GET …/checks */
    public record ControlesResume(long bloquants, long avertissements) {}

    /** GET …/activity : une entrée par semaine depuis l'ouverture. */
    public record Semaine(int semaine, LocalDate debut, long saisies, long validations) {}

    /** GET …/alerts (AttentionPoint). */
    public record PointAttention(String key, String label, String detail, long nombre) {}

    /** GET …/my-tasks (CampaignTask) : FAIT, EN_COURS, A_FAIRE. */
    public record TacheCampagne(String id, String titre, String detail, String etat, LocalDate echeance,
                                String section) {}

    /** GET …/tasks (ReportTask) : onglets mes-rubriques, a-valider, controles, rejets. */
    public record TacheLigne(String id, String tab, String section, String element, String etat,
                             LocalDateTime date, String motif, String proprietaire) {}
}
