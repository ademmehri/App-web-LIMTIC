package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Entity
@Table(name = "etablissements")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Etablissement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 200)
    @Column(unique = true)
    private String nom;

    @Size(max = 200)
    private String universite;

    @Size(max = 100)
    private String ville;
}