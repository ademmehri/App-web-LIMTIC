package org.projetweb.projetweb.model.audit;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Une entrée du journal d'audit. Jamais modifiée après l'écriture, sauf {@link #elementSupprime}
 * (posé quand l'élément est supprimé, pour que le front ne propose plus de lien).
 * {@code avant} et {@code apres} : JSON déjà nettoyé (CIN masqué, aucun mot de passe ni jeton).
 */
@Entity
@Table(name = "audit_log", indexes = {
        @Index(name = "idx_audit_date", columnList = "date_action"),
        @Index(name = "idx_audit_action", columnList = "action"),
        @Index(name = "idx_audit_type_element", columnList = "type_element, element_id"),
        @Index(name = "idx_audit_email", columnList = "email")
})
@Getter
@Setter
@NoArgsConstructor
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 36, unique = true)
    private String uid;

    @Column(name = "date_action", nullable = false)
    private Instant date;

    /** Utilisateur au moment de l'action (copie : le compte peut changer ou disparaître). */
    private Long compteId;

    @Column(length = 210)
    private String auteurNom;

    @Column(length = 150)
    private String email;

    /** ADMIN, DIRECTEUR, CHERCHEUR, UTILISATEUR ou SYSTEME. */
    @Column(nullable = false, length = 20)
    private String role;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ActionAudit action;

    @Enumerated(EnumType.STRING)
    @Column(name = "type_element", nullable = false, length = 30)
    private TypeAudit type;

    @Column(name = "element_id", length = 80)
    private String elementId;

    @Column(length = 500)
    private String libelle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OrigineAudit origine;

    @Column(length = 64)
    private String ip;

    @Column(length = 60)
    private String navigateur;

    @Column(length = 60)
    private String systeme;

    @Column(length = 1000)
    private String motif;

    @Column(length = 255)
    private String fichier;

    private Integer lignes;

    @Column(columnDefinition = "TEXT")
    private String avant;

    @Column(columnDefinition = "TEXT")
    private String apres;

    private boolean elementSupprime;

    /** Auteur, e-mail et libellé sans accents ni majuscules (recherche « q »). */
    @Column(length = 1000)
    private String recherche;
}
