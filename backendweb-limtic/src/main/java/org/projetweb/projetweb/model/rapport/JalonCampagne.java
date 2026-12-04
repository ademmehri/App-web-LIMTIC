package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Passage d'une étape à l'autre (y compris la réouverture), avec son auteur, son motif et le forçage. */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class JalonCampagne {

    @Enumerated(EnumType.STRING)
    @Column(name = "etape", length = 20, nullable = false)
    private EtapeCampagne etape;

    @Column(name = "date_jalon", nullable = false)
    private LocalDateTime date;

    @Column(name = "auteur", length = 200)
    private String auteur;

    @Column(name = "motif", length = 1000)
    private String motif;

    @Column(name = "force_passage", nullable = false)
    private boolean force;

    /** Lien vers le compte rendu de la réunion associée (déposé plus tard). */
    @Column(name = "compte_rendu", length = 500)
    private String compteRendu;
}
