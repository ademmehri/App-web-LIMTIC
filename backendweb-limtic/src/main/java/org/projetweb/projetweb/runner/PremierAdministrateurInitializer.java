package org.projetweb.projetweb.runner;

import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.regex.Pattern;

/**
 * Premier démarrage : si aucun compte administrateur ou directeur n'existe, crée un compte
 * ROLE_ADMIN à partir de ADMIN_EMAIL et ADMIN_PASSWORD. Ne fait rien dès qu'un administrateur
 * existe (les variables peuvent alors être retirées). Le mot de passe est marqué provisoire.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE) // avant les données de démonstration, qui créent un directeur
@Slf4j
public class PremierAdministrateurInitializer implements ApplicationRunner {

    static final int LONGUEUR_MIN_MOT_DE_PASSE = 12;
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final CompteRepository compteRepository;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String motDePasse;

    public PremierAdministrateurInitializer(CompteRepository compteRepository,
                                            PasswordEncoder passwordEncoder,
                                            @Value("${app.admin.email:}") String email,
                                            @Value("${app.admin.mot-de-passe:}") String motDePasse) {
        this.compteRepository = compteRepository;
        this.passwordEncoder = passwordEncoder;
        this.email = email == null ? "" : email.trim();
        this.motDePasse = motDePasse == null ? "" : motDePasse;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        creerSiAucunAdministrateur();
    }

    /** @return vrai si un compte a été créé */
    boolean creerSiAucunAdministrateur() {
        if (compteRepository.existsByRoleIn(List.of(Role.ROLE_ADMIN, Role.ROLE_DIRECTEUR))) return false;

        if (email.isEmpty() || motDePasse.isEmpty()) {
            log.warn("Aucun compte administrateur : définissez ADMIN_EMAIL et ADMIN_PASSWORD "
                    + "pour créer le premier compte au prochain démarrage.");
            return false;
        }
        if (!EMAIL.matcher(email).matches()) {
            throw new IllegalStateException("ADMIN_EMAIL n'est pas une adresse e-mail valide.");
        }
        if (motDePasse.length() < LONGUEUR_MIN_MOT_DE_PASSE) {
            throw new IllegalStateException("ADMIN_PASSWORD doit contenir au moins "
                    + LONGUEUR_MIN_MOT_DE_PASSE + " caractères.");
        }
        if (compteRepository.existsByEmail(email)) {
            // Par sécurité, un compte existant n'est jamais promu automatiquement.
            log.error("ADMIN_EMAIL correspond à un compte existant non administrateur : aucun compte créé. "
                    + "Choisissez une autre adresse.");
            return false;
        }
        Compte admin = Compte.builder()
                .nom("Administrateur")
                .prenom("LIMTIC")
                .email(email)
                .motDePasse(passwordEncoder.encode(motDePasse))
                .role(Role.ROLE_ADMIN)
                .actif(true)
                .motDePasseProvisoire(true)
                .build();
        compteRepository.save(admin);
        log.info("Premier compte administrateur créé ({}). Changez son mot de passe à la première connexion.", email);
        return true;
    }
}
