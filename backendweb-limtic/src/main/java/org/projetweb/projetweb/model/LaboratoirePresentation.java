package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Présentation du laboratoire : un seul enregistrement, contenu complet stocké en JSON. */
@Entity
@Table(name = "laboratoire_presentation")
@Getter
@Setter
@NoArgsConstructor
public class LaboratoirePresentation {

    @Id
    private Long id = 1L;

    @Column(columnDefinition = "TEXT")
    private String contenuJson;

    private LocalDateTime updatedAt;
}
