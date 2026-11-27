package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.projetweb.projetweb.model.enums.Corps;

@Entity
@Table(name = "grade_corps")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class GradeCorps {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    @Column(unique = true)
    private String grade;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Corps corps;
}