package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.events.DoctorantSoutenuEvent;
import org.springframework.data.domain.AfterDomainEventPublication;
import org.springframework.data.domain.DomainEvents;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

@Entity
@Table(name = "doctorants")
@Getter
@Setter
@NoArgsConstructor
public class Doctorant extends PersonneRapport {

    @NotBlank
    @Size(max = 1000)
    @Column(length = 1000)
    private String sujetThese;

    @ManyToMany
    @JoinTable(
            name = "doctorant_directeurs",
            joinColumns = @JoinColumn(name = "doctorant_id"),
            inverseJoinColumns = @JoinColumn(name = "chercheur_id")
    )
    private List<Chercheur> directeurs = new ArrayList<>();

    private LocalDate dateInscription;
    private Integer anneePremiereInscription;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StatutDoctorant statut = StatutDoctorant.EN_COURS;

    private LocalDate dateSoutenance;

    @Size(max = 50)
    private String mention;

    @ManyToOne
    @JoinColumn(name = "axe_id")
    private Domaine axe;

    // ── I-07 : detection du passage a "soutenu" ───────────────────────────
    @Transient
    private StatutDoctorant statutPrecedent;

    @PostLoad
    void memoriserStatut() {
        this.statutPrecedent = this.statut;
    }

    @DomainEvents
    Collection<Object> evenements() {
        if (statut == StatutDoctorant.SOUTENU && statutPrecedent != StatutDoctorant.SOUTENU) {
            return List.of(new DoctorantSoutenuEvent(this));
        }
        return List.of();
    }

    @AfterDomainEventPublication
    void apresPublication() {
        this.statutPrecedent = this.statut;
    }
}