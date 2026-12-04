package org.projetweb.projetweb.dto.RapportDtos;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/** Génération, versions et téléchargements (report.model.ts : GenerateRequest, GenerationTask, ReportVersionDetail…). */
public final class FichiersDtos {

    private FichiersDtos() {}

    /** POST /api/report/{year}/generate */
    public record GenerationRequest(@NotEmpty @Size(max = 4) List<String> formats,
                                    @JsonProperty("final") boolean finale, boolean withCin) {}

    public record TacheCree(String tacheId) {}

    /** Progression d'un fichier : EN_ATTENTE, EN_COURS, PRET, ECHEC, ANNULE ; {@code moteur} pour un PDF. */
    public record FichierTache(String format, String nom, int progression, String etat, Long taille, String erreur,
                               Long fichierId, String moteur) {}

    /** GET /api/report/tasks/{id} : EN_COURS, TERMINEE ou ANNULEE. */
    public record Tache(String id, int annee, String etat, Long versionId, List<FichierTache> fichiers) {}

    public record Fichier(long id, long versionId, String format, String nom, long taille, String sha256,
                          long telechargements, boolean telechargeParMoi, String moteur) {}

    /** GET /api/report/{year}/versions?detail=true */
    public record VersionDetail(long id, int numero, int annee, String nature, boolean avecCin, LocalDateTime date,
                                String auteur, List<Fichier> fichiers, Fichier signe, boolean archivee) {}

    /** GET /api/report/{year}/versions : PRETE, EN_COURS ou ECHEC. */
    public record Version(long id, String nom, String nature, List<String> formats, LocalDateTime date, String auteur,
                          String etat, long telechargements) {}

    /** GET /api/report/files/{id}/download : lien signé valable 10 minutes. */
    public record LienSigne(String url, LocalDateTime expireLe) {}

    public record Telechargement(String par, LocalDateTime le) {}
}
