package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.UUID;

@Entity
@Table(name = "audit_logs", indexes = {
        @Index(name = "idx_audit_date", columnList = "date"),
        @Index(name = "idx_audit_action", columnList = "action"),
        @Index(name = "idx_audit_entite", columnList = "entite"),
        @Index(name = "idx_audit_email", columnList = "email")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 36)
    @Builder.Default
    private String uid = UUID.randomUUID().toString();

    @Column(nullable = false, length = 30)
    private String action;

    @Column(nullable = false, length = 30)
    private String entite;

    @Column(length = 255)
    private String libelle;

    private Long entiteId;

    @Column(length = 150)
    private String auteur;

    @Column(length = 150)
    private String email;

    @Column(length = 500)
    private String photoUrl;

    @Column(length = 30)
    private String role;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String origine = "BACK_OFFICE";

    @Column(nullable = false)
    @Builder.Default
    private OffsetDateTime date = OffsetDateTime.now(ZoneId.of("Africa/Tunis"));

    @Column(columnDefinition = "TEXT")
    private String motif;

    @Column(length = 255)
    private String fichier;

    private Integer lignes;

    @Column(length = 64)
    private String ip;

    @Column(length = 120)
    private String navigateur;

    @Column(length = 120)
    private String systeme;

    private OffsetDateTime dateAvant;

    @Column(columnDefinition = "TEXT")
    private String avantJson;

    @Column(columnDefinition = "TEXT")
    private String apresJson;
}
