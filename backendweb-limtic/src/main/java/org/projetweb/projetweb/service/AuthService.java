package org.projetweb.projetweb.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.AuthDtoss.*;
import org.projetweb.projetweb.dto.DomaineDtos.DomaineSimpleDto;
import org.projetweb.projetweb.exception.CompteDejaExistantException;
import org.projetweb.projetweb.exception.MotDePasseIncorrectException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.PasswordResetToken;
import org.projetweb.projetweb.model.RefreshToken;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.PasswordResetTokenRepository;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private final CompteRepository compteRepository;
    private final DomaineRepository domaineRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final RefreshTokenService refreshTokenService;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final AuditService auditService;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${app.google.client-id:}")
    private String googleClientId;

    @Value("${app.frontend.url:http://localhost:4200}")
    private String frontendUrl;

    private final SecureRandom secureRandom = new SecureRandom();

    @Transactional
    public AuthResponse inscrire(InscriptionRequest request) {
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException("Email déjà utilisé : " + request.getEmail());
        }

        List<Domaine> domaines = resoudreDomaines(request.getDomaineIds());

        Compte compte = Compte.builder()
                .nom(request.getNom())
                .prenom(request.getPrenom())
                .email(request.getEmail())
                .motDePasse(passwordEncoder.encode(request.getMotDePasse()))
                .role(Role.ROLE_UTILISATEUR)
                .actif(true)
                .domainesInterets(domaines)
                .build();

        compteRepository.save(compte);
        log.info("Nouvel utilisateur inscrit : {} — {} domaine(s) sélectionné(s)",
                compte.getEmail(), domaines.size());
        auditService.enregistrer(compte, "CREATION", "COMPTE", compte.getId(),
                compte.getPrenom() + " " + compte.getNom(), "Inscription utilisateur");

        return construireAuthResponse(compte);
    }

    public AuthResponse connecter(ConnexionRequest request) {
        Authentication auth = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getMotDePasse()));

        Compte compte = (Compte) auth.getPrincipal();
        log.info("Connexion réussie : {}", compte.getEmail());
        auditService.enregistrer(compte, "CONNEXION", "COMPTE", compte.getId(),
                compte.getPrenom() + " " + compte.getNom(), "Connexion réussie");

        return construireAuthResponse(compte);
    }

    @Transactional
    public AuthResponse connecterAvecGoogle(String credential) {
        if (googleClientId == null || googleClientId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "GOOGLE_REFUSE");
        }

        GoogleIdToken.Payload payload;
        try {
            GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                    new NetHttpTransport(), GsonFactory.getDefaultInstance())
                    .setAudience(Collections.singletonList(googleClientId))
                    .setIssuers(List.of("accounts.google.com", "https://accounts.google.com"))
                    .build();
            GoogleIdToken idToken = verifier.verify(credential);
            if (idToken == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton Google invalide ou expiré.");
            }
            payload = idToken.getPayload();
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton Google invalide ou expiré.");
        }

        if (!Boolean.TRUE.equals(payload.getEmailVerified())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "GOOGLE_REFUSE");
        }

        String sub = payload.getSubject();
        String email = payload.getEmail();
        String familyName = Optional.ofNullable((String) payload.get("family_name")).orElse("Utilisateur");
        String givenName = Optional.ofNullable((String) payload.get("given_name")).orElse("LIMTIC");

        boolean nouveau = false;
        Compte compte = compteRepository.findByGoogleSub(sub).orElse(null);

        if (compte == null) {
            compte = compteRepository.findByEmail(email).orElse(null);
            if (compte != null) {
                if (compte.getGoogleSub() != null && !compte.getGoogleSub().equals(sub)) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "GOOGLE_REFUSE");
                }
                compte.setGoogleSub(sub);
                compte = compteRepository.save(compte);
            } else {
                byte[] randomPass = new byte[32];
                secureRandom.nextBytes(randomPass);
                compte = Compte.builder()
                        .nom(familyName)
                        .prenom(givenName)
                        .email(email)
                        .motDePasse(passwordEncoder.encode(Base64.getEncoder().encodeToString(randomPass)))
                        .role(Role.ROLE_UTILISATEUR)
                        .actif(true)
                        .googleSub(sub)
                        .build();
                compte = compteRepository.save(compte);
                nouveau = true;
            }
        }

        if (!compte.isActif()) {
            throw new DisabledException("Compte désactivé.");
        }

        auditService.enregistrer(compte, nouveau ? "CREATION" : "CONNEXION", "COMPTE", compte.getId(),
                compte.getPrenom() + " " + compte.getNom(),
                nouveau ? "Création de compte via Google" : "Connexion Google");

        AuthResponse res = construireAuthResponse(compte);
        res.setNouveauCompte(nouveau);
        return res;
    }

    @Transactional
    public void demanderReinitialisationMotDePasse(String email) {
        compteRepository.findByEmail(email).ifPresent(compte -> {
            passwordResetTokenRepository.invalidateAllForCompte(compte);

            byte[] bytes = new byte[32];
            secureRandom.nextBytes(bytes);
            String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            String hash = sha256Hex(rawToken);

            PasswordResetToken prt = PasswordResetToken.builder()
                    .tokenHash(hash)
                    .compte(compte)
                    .expiresAt(LocalDateTime.now().plusMinutes(30))
                    .used(false)
                    .build();
            passwordResetTokenRepository.save(prt);

            String link = frontendUrl.replaceAll("/+$", "") + "/auth/reinitialisation?token=" + rawToken;
            envoyerEmail(compte.getEmail(),
                    "LIMTIC — Réinitialisation de votre mot de passe",
                    "Bonjour " + compte.getPrenom() + ",\n\n"
                    + "Vous avez demandé la réinitialisation de votre mot de passe.\n"
                    + "Utilisez ce lien (valable 30 minutes) :\n" + link + "\n\n"
                    + "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.");

            auditService.enregistrer(compte, "MODIFICATION", "COMPTE", compte.getId(),
                    compte.getEmail(), "Demande de réinitialisation de mot de passe");
        });
    }

    @Transactional
    public void reinitialiserMotDePasse(String token, String nouveauMotDePasse) {
        if (nouveauMotDePasse == null || nouveauMotDePasse.length() < 8) {
            throw new IllegalArgumentException("MOT_DE_PASSE_FAIBLE");
        }
        String hash = sha256Hex(token);
        PasswordResetToken prt = passwordResetTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new IllegalArgumentException("JETON_INVALIDE"));

        if (prt.isUsed() || prt.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("JETON_INVALIDE");
        }

        Compte compte = prt.getCompte();
        compte.setMotDePasse(passwordEncoder.encode(nouveauMotDePasse));
        compte.setMotDePasseProvisoire(false);
        compteRepository.save(compte);

        prt.setUsed(true);
        passwordResetTokenRepository.save(prt);

        refreshTokenService.supprimerParCompte(compte);
        auditService.enregistrer(compte, "MODIFICATION", "COMPTE", compte.getId(),
                compte.getEmail(), "Mot de passe réinitialisé via jeton");
    }

    public AuthResponse rafraichirToken(RefreshTokenRequest request) {
        RefreshToken refreshToken = refreshTokenService.trouverParToken(request.getRefreshToken());
        refreshTokenService.verifierExpiration(refreshToken);

        Compte compte = refreshToken.getCompte();
        String newAccessToken = jwtService.generateToken(compte);

        return construireAuthResponse(compte, newAccessToken, refreshToken.getToken());
    }

    @Transactional
    public void deconnecter(Compte compte) {
        refreshTokenService.supprimerParCompte(compte);
        log.info("Déconnexion : {}", compte.getEmail());
    }

    @Transactional
    public Compte modifierProfil(Compte compte, String nom, String prenom, String email) {
        compte.setNom(nom);
        compte.setPrenom(prenom);
        compte.setEmail(email);
        return compteRepository.save(compte);
    }

    @Transactional
    public void changerMotDePasse(Compte compte, ChangerMotDePasseRequest request) {
        if (!passwordEncoder.matches(request.getAncienMotDePasse(), compte.getMotDePasse())) {
            throw new MotDePasseIncorrectException("L'ancien mot de passe est incorrect.");
        }
        compte.setMotDePasse(passwordEncoder.encode(request.getNouveauMotDePasse()));
        compte.setMotDePasseProvisoire(false);
        compteRepository.save(compte);
        refreshTokenService.supprimerParCompte(compte);
    }

    @Transactional(readOnly = true)
    public List<DomaineSimpleDto> obtenirDomainesInterets(Compte compte) {
        Compte fresh = compteRepository.findByEmailAvecDomaines(compte.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Compte introuvable."));

        return fresh.getDomainesInterets().stream()
                .map(d -> new DomaineSimpleDto(d.getId(), d.getNom(), d.getDescription()))
                .toList();
    }

    @Transactional
    public List<DomaineSimpleDto> mettreAJourDomainesInterets(Compte compte, List<Long> domaineIds) {
        List<Domaine> domaines = resoudreDomaines(domaineIds);
        Compte fresh = compteRepository.findById(compte.getId())
                .orElseThrow(() -> new IllegalArgumentException("Compte introuvable."));

        fresh.setDomainesInterets(domaines);
        compteRepository.save(fresh);

        return domaines.stream()
                .map(d -> new DomaineSimpleDto(d.getId(), d.getNom(), d.getDescription()))
                .toList();
    }

    @Transactional
    public AuthResponse creerCompteAdmin(CreationCompteAdminRequest request) {
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException("Email déjà utilisé : " + request.getEmail());
        }
        Compte compte = buildCompteAdmin(request);
        compteRepository.save(compte);
        auditService.enregistrer(compte, "CREATION", "COMPTE", compte.getId(),
                compte.getPrenom() + " " + compte.getNom(), "Création de compte administrateur");
        return construireAuthResponse(compte);
    }

    @Transactional
    public Compte creerCompteAdminn(CreationCompteAdminRequest request) {
        if (compteRepository.existsByEmail(request.getEmail())) {
            throw new CompteDejaExistantException("Email déjà utilisé : " + request.getEmail());
        }
        return compteRepository.save(buildCompteAdmin(request));
    }

    @Transactional
    public AuthResponse regenererTokens(Compte compte) {
        refreshTokenService.supprimerParCompte(compte);
        return construireAuthResponse(compte);
    }

    private List<Domaine> resoudreDomaines(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return new ArrayList<>();
        List<Domaine> domaines = domaineRepository.findAllById(ids);
        long distincts = ids.stream().distinct().count();
        if (domaines.size() != distincts) {
            throw new IllegalArgumentException("Un ou plusieurs domaines sont introuvables.");
        }
        return domaines;
    }

    private Compte buildCompteAdmin(CreationCompteAdminRequest request) {
        return Compte.builder()
                .nom(request.getNom())
                .prenom(request.getPrenom())
                .email(request.getEmail())
                .motDePasse(passwordEncoder.encode(request.getMotDePasse()))
                .role(request.getRole() != null ? request.getRole() : Role.ROLE_UTILISATEUR)
                .actif(true)
                .build();
    }

    private AuthResponse construireAuthResponse(Compte compte) {
        String accessToken = jwtService.generateToken(compte);
        RefreshToken refreshToken = refreshTokenService.creerRefreshToken(compte);
        return construireAuthResponse(compte, accessToken, refreshToken.getToken());
    }

    private AuthResponse construireAuthResponse(Compte compte, String accessToken, String refreshToken) {
        AuthResponse reponse = new AuthResponse(
                accessToken,
                refreshToken,
                compte.getId(),
                compte.getNom(),
                compte.getPrenom(),
                compte.getEmail(),
                compte.getRole().name()
        );
        reponse.setMotDePasseProvisoire(Boolean.TRUE.equals(compte.getMotDePasseProvisoire()));
        return reponse;
    }

    private void envoyerEmail(String to, String subject, String body) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (sender == null) {
            log.info("SMTP non configuré — e-mail non envoyé à {} (sujet: {})", to, subject);
            return;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(body);
            sender.send(msg);
        } catch (Exception e) {
            log.warn("Échec d'envoi d'e-mail à {} : {}", to, e.getMessage());
        }
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
