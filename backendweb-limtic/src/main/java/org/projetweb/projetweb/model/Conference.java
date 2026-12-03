package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.projetweb.projetweb.model.enums.ClasseCore;
import org.projetweb.projetweb.model.enums.Indexation;

import java.time.LocalDateTime;

/** H-02 : conférence réutilisable (autocomplétion) avec son classement CORE. */
@Entity
@Table(name = "conferences")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Conference {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 255)
    @Column(nullable = false, unique = true)
    private String nom;

    @Size(max = 50)
    private String acronyme;

    @Enumerated(EnumType.STRING)
    private ClasseCore coreRank;

    /** Indexation habituelle de la conférence (IEEE, ACM, Scopus...). */
    @Enumerated(EnumType.STRING)
    private Indexation indexation;

    @Size(max = 50)
    private String sourceClassement;

    @Column(updatable = false)
    private LocalDateTime dateCreation;

    private LocalDateTime dateDerniereModification;

    @PrePersist
    protected void onCreate() {
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }
}
