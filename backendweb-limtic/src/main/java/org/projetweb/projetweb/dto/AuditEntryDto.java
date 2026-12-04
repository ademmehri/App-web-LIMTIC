package org.projetweb.projetweb.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AuditEntryDto {
    private Long id;
    private String uid;
    private String action;
    private String entite;
    private String libelle;
    private Long entiteId;
    private String auteur;
    private String email;
    private String photoUrl;
    private String role;
    private String origine;
    private OffsetDateTime date;
    private String motif;
    private String fichier;
    private Integer lignes;
    private String ip;
    private String navigateur;
    private String systeme;

    // Detail fields (GET /api/admin/audit/{id})
    private OffsetDateTime dateAvant;
    private Map<String, Object> avant;
    private Map<String, Object> apres;
}
