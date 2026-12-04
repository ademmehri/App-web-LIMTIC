package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/** Campagne du rapport d'activité d'une année : étape, échéances, responsables des rubriques, historique. */
@Entity
@Table(name = "rapport_campagnes")
@Getter
@Setter
@NoArgsConstructor
public class CampagneRapport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private Integer annee;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EtapeCampagne etape = EtapeCampagne.PREPARATION;

    private LocalDate ouverture;
    private LocalDate finSaisie;
    private LocalDate finRevue;
    private LocalDate cloturePrevue;
    /** Arrêté du budget (F18), 31 octobre de l'année par défaut. */
    private LocalDate arreteBudget;
    /** Date réelle de clôture ; remise à {@code null} à la réouverture. */
    private LocalDate cloture;

    private boolean relancesActives;
    /** Jours avant la fin de la saisie, séparés par des virgules (« 7,2 »). */
    @Column(length = 100)
    private String relancesJoursAvant = "7,2";

    /** Date de la reprise des données permanentes de l'année précédente. */
    private LocalDateTime repriseLe;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "rapport_campagne_rubriques", joinColumns = @JoinColumn(name = "campagne_id"))
    @OrderColumn(name = "ordre")
    private List<RubriqueCampagne> rubriques = new ArrayList<>();

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "rapport_campagne_jalons", joinColumns = @JoinColumn(name = "campagne_id"))
    @OrderColumn(name = "ordre")
    private List<JalonCampagne> historique = new ArrayList<>();

    /** Avertissements ignorés (jamais un contrôle bloquant). */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "rapport_campagne_controles_ignores", joinColumns = @JoinColumn(name = "campagne_id"))
    @OrderColumn(name = "ordre")
    private List<ControleIgnore> controlesIgnores = new ArrayList<>();

    /**
     * Valeurs du récapitulatif figées à la clôture (JSON { cle: nombre | null }) : valeurs « N-1 » de la
     * campagne suivante. Recalculées à chaque nouvelle clôture.
     */
    @Column(columnDefinition = "TEXT")
    private String recapitulatifCloture;

    @Column(length = 150)
    private String creePar;

    @Column(updatable = false)
    private LocalDateTime creeLe;

    @PrePersist
    void onCreate() {
        if (creeLe == null) creeLe = LocalDateTime.now();
    }

    public Optional<RubriqueCampagne> rubrique(String code) {
        return rubriques.stream().filter(r -> r.getCode().equals(code)).findFirst();
    }

    public boolean estNeant(String code) {
        return rubrique(code).map(RubriqueCampagne::isNeant).orElse(false);
    }
}
