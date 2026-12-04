package org.projetweb.projetweb.service.rapport.generation;

import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.LienSigne;
import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.Telechargement;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.model.rapport.TelechargementRapport;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.projetweb.projetweb.repository.rapport.TelechargementRapportRepository;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.*;
import java.util.Base64;
import java.util.List;

/**
 * Téléchargement sécurisé des fichiers du rapport : un administrateur (ou le directeur) obtient un lien signé
 * HMAC-SHA256, valable 10 minutes, propre à son compte ; le lien est vérifié (signature, échéance, compte actif,
 * droit sur une version avec CIN) au moment du téléchargement, qui est enregistré dans l'historique.
 */
@Service
public class TelechargementService {

    public static final Duration VALIDITE = Duration.ofMinutes(10);

    private final RapportGenereRepository fichiers;
    private final TelechargementRapportRepository telechargements;
    private final CompteRepository comptes;
    private final JournalRapport journal;
    private final byte[] cle;
    private final String urlBase;
    private final Clock horloge;

    @org.springframework.beans.factory.annotation.Autowired
    public TelechargementService(RapportGenereRepository fichiers, TelechargementRapportRepository telechargements,
                                 CompteRepository comptes, JournalRapport journal,
                                 @Value("${application.jwt.secret}") String secret,
                                 @Value("${app.fichiers.url-base:http://localhost:8080}") String urlBase) {
        this(fichiers, telechargements, comptes, journal, secret, urlBase, Clock.systemUTC());
    }

    TelechargementService(RapportGenereRepository fichiers, TelechargementRapportRepository telechargements,
                          CompteRepository comptes, JournalRapport journal, String secret, String urlBase, Clock horloge) {
        this.fichiers = fichiers;
        this.telechargements = telechargements;
        this.comptes = comptes;
        this.journal = journal;
        this.cle = deriver(secret);
        this.urlBase = urlBase.endsWith("/") ? urlBase.substring(0, urlBase.length() - 1) : urlBase;
        this.horloge = horloge;
    }

    /** Clé propre aux liens de téléchargement, dérivée du secret de l'application (jamais le secret JWT lui-même). */
    private static byte[] deriver(String secret) {
        try {
            return MessageDigest.getInstance("SHA-256")
                    .digest(("limtic-rapport-telechargement:" + secret).getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public record Contenu(RapportGenere fichier, Path chemin) {}

    /** GET /api/report/files/{id}/download */
    public LienSigne lien(long fichierId, Compte moi) {
        RapportGenere f = fichier(fichierId);
        verifierDroit(f, moi);
        long expire = Instant.now(horloge).plus(VALIDITE).getEpochSecond();
        String sig = signer(fichierId, moi.getId(), expire);
        String url = urlBase + "/api/report/files/" + fichierId + "/contenu?u=" + moi.getId() + "&exp=" + expire + "&sig=" + sig;
        return new LienSigne(url, LocalDateTime.ofInstant(Instant.ofEpochSecond(expire), ZoneId.systemDefault()));
    }

    /** Lien ouvert : signature, échéance, compte encore actif et autorisé ; téléchargement enregistré. */
    public Contenu ouvrir(long fichierId, long compteId, long expire, String sig) {
        if (sig == null || !MessageDigest.isEqual(signer(fichierId, compteId, expire).getBytes(StandardCharsets.US_ASCII),
                sig.getBytes(StandardCharsets.US_ASCII))) {
            throw new AccessDeniedException("Lien de téléchargement invalide.");
        }
        if (Instant.now(horloge).getEpochSecond() > expire) {
            throw new AccessDeniedException("Lien de téléchargement expiré : demandez-en un nouveau.");
        }
        Compte c = comptes.findById(compteId).filter(Compte::isActif)
                .orElseThrow(() -> new AccessDeniedException("Compte inactif."));
        RapportGenere f = fichier(fichierId);
        verifierDroit(f, c);
        Path p = Path.of(f.getChemin());
        if (!Files.isRegularFile(p)) throw new ResourceNotFoundException("Fichier absent du serveur : " + f.getNom());
        telechargements.save(new TelechargementRapport(f.getId(), JournalRapport.nomAffiche(c), c.getEmail()));
        journal.enregistrer("TELECHARGEMENT", f.getAnnee(), f.getNom() + (f.isAvecCin() ? " (avec CIN)" : ""), c, null, false);
        return new Contenu(f, p);
    }

    public List<Telechargement> historique(long fichierId, Compte moi) {
        RapportGenere f = fichier(fichierId);
        verifierDroit(f, moi);
        return telechargements.findByFichierIdOrderByLeDesc(fichierId).stream()
                .map(t -> new Telechargement(t.getPar(), t.getLe())).toList();
    }

    /** Administration et direction ; une version avec CIN : directeur seulement. */
    static void verifierDroit(RapportGenere f, Compte c) {
        if (c == null || c.getRole() == null || !c.getRole().estStaff()) {
            throw new AccessDeniedException("Téléchargement réservé à l'administration et à la direction.");
        }
        if (f.isAvecCin() && !GenerationService.directeur(c)) {
            throw new AccessDeniedException("Version avec CIN : directeur seulement.");
        }
    }

    String signer(long fichierId, long compteId, long expire) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(cle, "HmacSHA256"));
            byte[] h = mac.doFinal((fichierId + ":" + compteId + ":" + expire).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(h);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private RapportGenere fichier(long id) {
        return fichiers.findById(id).orElseThrow(() -> new ResourceNotFoundException("fichier", id));
    }
}
