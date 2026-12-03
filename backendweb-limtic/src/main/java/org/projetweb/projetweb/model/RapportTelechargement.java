package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "rapport_telechargements")
@Getter @Setter @NoArgsConstructor
public class RapportTelechargement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long fichierId;

    @Column(length = 150)
    private String par;

    @Column(name = "le_date", nullable = false)
    private LocalDateTime le = LocalDateTime.now();
}
