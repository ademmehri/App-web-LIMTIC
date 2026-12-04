package org.projetweb.projetweb.dto.AuditDtos;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.databind.JsonNode;

import java.time.OffsetDateTime;
import java.util.List;

/** Formats de {@code audit.model.ts} (front). */
public final class AuditDtos {

    private AuditDtos() {}

    /** AuditEntry. {@code ip}, {@code navigateur}, {@code systeme} : administrateur et directeur seulement. */
    public record AuditEntree(Long id, String uid, String action, String entite, String libelle, Object entiteId,
                              String auteur, String email, String photoUrl, String role, String origine,
                              OffsetDateTime date, String motif, String fichier, Integer lignes,
                              String ip, String navigateur, String systeme) {}

    /** AuditDetail : l'entrée, avec l'état avant et après l'action. */
    public record AuditDetail(@JsonUnwrapped AuditEntree entree, OffsetDateTime dateAvant, JsonNode avant,
                              JsonNode apres) {}

    public record AuditPage(List<AuditEntree> items, long total, int page, int taille) {}

    public record AuditUtilisateur(String email, String nom, String role) {}

    /** Filtres de GET /api/admin/audit et /export. */
    public record AuditFiltre(String q, String action, String type, String utilisateur, String role, String element,
                              String du, String au, String tri) {}
}
