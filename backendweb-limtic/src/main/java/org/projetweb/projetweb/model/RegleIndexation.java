package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.*;
import org.projetweb.projetweb.model.enums.Indexation;

/**
 * H-04 : table configurable « indexation -> publication impactée » (rapport, rubrique II-1).
 * La règle exacte est à confirmer avec l'encadrant (question II-1) : elle se change ici,
 * sans toucher au code.
 */
@Entity
@Table(name = "regles_indexation")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class RegleIndexation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, unique = true)
    private Indexation indexation;

    @Column(nullable = false)
    private boolean impactee;
}
