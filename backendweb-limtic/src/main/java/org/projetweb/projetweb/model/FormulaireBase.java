package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDateTime;
import java.time.Year;

/** Champs communs a tous les formulaires du rapport (cahier des charges §14.1). */
@MappedSuperclass
@Getter
@Setter
public abstract class FormulaireBase {

    @Enumerated(EnumType.STRING)
    @Column(name = "statut_validation")
    private StatutValidation statutValidation = StatutValidation.BROUILLON;

    private Integer anneeReference;

    @Column(length = 150)
    private String creePar;

    @Column(length = 150)
    private String validePar;

    private LocalDateTime valideLe;

    @Column(length = 500)
    private String motifRejet;

    /** Import qui a créé cette fiche (annulable pendant 24 h), sinon null. */
    @Column(name = "import_id")
    private Long importId;

    public abstract Long getId();

    protected void initialiserSuivi() {
        if (statutValidation == null) statutValidation = StatutValidation.BROUILLON;
        if (anneeReference == null) anneeReference = Year.now().getValue();
        if (creePar == null) creePar = utilisateurCourant();
    }

    private static String utilisateurCourant() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !a.isAuthenticated() || "anonymousUser".equals(a.getPrincipal())) {
            return "systeme";
        }
        return a.getName();
    }
}