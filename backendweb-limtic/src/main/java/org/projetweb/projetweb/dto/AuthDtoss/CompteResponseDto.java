package org.projetweb.projetweb.dto.AuthDtoss;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.projetweb.projetweb.model.Compte;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CompteResponseDto {
    private Long id;
    private String nom;
    private String prenom;
    private String email;
    private String role;
    private boolean actif;
    private LocalDateTime dateCreation;

    public static CompteResponseDto from(Compte c) {
        if (c == null) return null;
        return CompteResponseDto.builder()
                .id(c.getId())
                .nom(c.getNom())
                .prenom(c.getPrenom())
                .email(c.getEmail())
                .role(c.getRole() != null ? c.getRole().name() : null)
                .actif(c.isActif())
                .dateCreation(c.getDateCreation())
                .build();
    }
}
