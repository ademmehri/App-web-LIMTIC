package org.projetweb.projetweb.model;



import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.projetweb.projetweb.model.enums.Role;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;


import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/*
 * Filet de sécurité : le hash du mot de passe n'est jamais sérialisé, même quand une entité
 * qui référence un compte (News.author, Chercheur.compte…) est renvoyée telle quelle.
 * Les réponses dédiées aux comptes passent par CompteDto.
 */
@JsonIgnoreProperties(value = {"motDePasse", "password"}, allowSetters = false)
@Entity
@Table(name = "comptes",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = "email")
        })
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Compte implements UserDetails {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    private String nom;

    @NotBlank
    @Size(max = 100)
    private String prenom;

    @NotBlank
    @Email
    @Size(max = 150)
    private String email;

    @NotBlank
    @Size(min = 8)
    private String motDePasse;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @Column(nullable = false)
    private boolean actif = true;
    // ── NOUVEAU ────────────────────────────────────────────────────────────
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "compte_domaines_interets",
            joinColumns        = @JoinColumn(name = "compte_id"),
            inverseJoinColumns = @JoinColumn(name = "domaine_id")
    )
    @Builder.Default
    private List<Domaine> domainesInterets = new ArrayList<>();
    // ──────────────────────────────────────────────────────────────────────

    @Column(updatable = false)
    private LocalDateTime dateCreation;

    private LocalDateTime dateDerniereModification;

    /** Vrai tant que l'utilisateur n'a pas remplace son mot de passe provisoire (import CSV). */
    @Builder.Default
    private Boolean motDePasseProvisoire = false;


    @PrePersist
    protected void onCreate() {
        dateCreation = LocalDateTime.now();
        dateDerniereModification = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        dateDerniereModification = LocalDateTime.now();
    }

    // === UserDetails implementation ===

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority(role.name()));
    }

    @Override
    public String getPassword() {
        return motDePasse;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() { return true; }

    @Override
    public boolean isAccountNonLocked() { return actif; }

    @Override
    public boolean isCredentialsNonExpired() { return true; }

    @Override
    public boolean isEnabled() { return actif; }
}
