package org.projetweb.projetweb.model.rapport;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Téléchargement effectif d'un fichier du rapport (historique, « Mes téléchargements »). */
@Entity
@Table(name = "rapport_telechargements", indexes = @Index(columnList = "fichier_id"))
@Getter
@Setter
@NoArgsConstructor
public class TelechargementRapport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "fichier_id", nullable = false)
    private Long fichierId;

    @Column(length = 200)
    private String par;

    @Column(length = 150)
    private String parEmail;

    @Column(nullable = false)
    private LocalDateTime le;

    public TelechargementRapport(Long fichierId, String par, String parEmail) {
        this.fichierId = fichierId;
        this.par = par;
        this.parEmail = parEmail;
        this.le = LocalDateTime.now();
    }
}
