package org.projetweb.projetweb.dto.AuthDtoss;

import lombok.Data;

@Data
public class AuthResponse {
    private String accessToken;
    private String refreshToken;
    private String type = "Bearer";
    private Long id;
    private String nom;
    private String prenom;
    private String email;
    private String role;
    private boolean motDePasseProvisoire;

    public AuthResponse(String accessToken, String refreshToken,
                        Long id, String nom, String prenom,
                        String email, String role) {
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.id = id;
        this.nom = nom;
        this.prenom = prenom;
        this.email = email;
        this.role = role;
    }
}
