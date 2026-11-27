package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.model.events.MasterienDiplomeEvent;
import org.springframework.data.domain.AfterDomainEventPublication;
import org.springframework.data.domain.DomainEvents;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

@Entity
@Table(name = "masteriens")
@Getter
@Setter
@NoArgsConstructor
public class Masterien extends PersonneRapport {

    @NotBlank
    @Size(max = 1000)
    @Column(length = 1000)
    private String sujetMemoire;

    @ManyToMany
    @JoinTable(
            name = "masterien_encadrants",
            joinColumns = @JoinColumn(name = "masterien_id"),
            inverseJoinColumns = @JoinColumn(name = "chercheur_id")
    )
    private List<Chercheur> encadrants = new ArrayList<>();

    @Size(max = 20)
    private String promotion; // ex. 2024-2025

    private Integer anneePremiereInscription;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StatutMasterien statut = StatutMasterien.EN_COURS;

    private LocalDate dateSoutenance;

    @Size(max = 50)
    private String mention;

    @ManyToOne
    @JoinColumn(name = "axe_id")
    private Domaine axe;

    // ── I-07 : detection du passage a "diplome" ───────────────────────────
    @Transient
    private StatutMasterien statutPrecedent;

    @PostLoad
    void memoriserStatut() {
        this.statutPrecedent = this.statut;
    }

    @DomainEvents
    Collection<Object> evenements() {
        if (statut == StatutMasterien.DIPLOME && statutPrecedent != StatutMasterien.DIPLOME) {
            return List.of(new MasterienDiplomeEvent(this));
        }
        return List.of();
    }

    @AfterDomainEventPublication
    void apresPublication() {
        this.statutPrecedent = this.statut;
    }
}