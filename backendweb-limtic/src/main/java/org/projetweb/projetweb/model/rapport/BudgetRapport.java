package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.FormulaireBase;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** F18 : budget de l'année, arrêté à la date fixée par la campagne. Un budget par année. */
@Entity
@Table(name = "rapport_budgets", uniqueConstraints = @UniqueConstraint(columnNames = "annee_reference"))
@Getter
@Setter
@NoArgsConstructor
public class BudgetRapport extends FormulaireBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "rapport_budget_lignes", joinColumns = @JoinColumn(name = "budget_id"))
    @OrderColumn(name = "ordre")
    private List<LigneBudget> lignes = new ArrayList<>();

    @Column(length = 200)
    private String misAJourPar;

    @Column(updatable = false)
    private LocalDateTime dateCreation;
    private LocalDateTime dateDerniereModification;

    @PrePersist
    void onCreate() {
        initialiserSuivi();
        dateCreation = LocalDateTime.now();
        dateDerniereModification = dateCreation;
    }

    @PreUpdate
    void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}
