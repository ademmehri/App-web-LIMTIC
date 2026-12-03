package org.projetweb.projetweb.security.limite;

import org.projetweb.projetweb.exception.TropDeTentativesException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Locale;

/**
 * Limitation des tentatives de connexion : au-delà de N échecs en X minutes pour un même e-mail
 * ou une même adresse IP, la connexion est refusée (429) jusqu'à l'expiration de la fenêtre.
 */
@Component
public class LimiteurConnexion {

    private final FenetreGlissante parEmail;
    private final FenetreGlissante parIp;

    @Autowired
    public LimiteurConnexion(
            @Value("${app.securite.connexion.max-echecs:5}") int maxEchecs,
            @Value("${app.securite.connexion.fenetre-minutes:15}") int fenetreMinutes) {
        this(maxEchecs, Duration.ofMinutes(fenetreMinutes), Clock.systemUTC());
    }

    LimiteurConnexion(int maxEchecs, Duration fenetre, Clock horloge) {
        this.parEmail = new FenetreGlissante(maxEchecs, fenetre, horloge);
        this.parIp = new FenetreGlissante(maxEchecs, fenetre, horloge);
    }

    /** Lève 429 si l'e-mail ou l'IP a atteint la limite. */
    public void verifier(String email, String ip) {
        long attente = Math.max(parEmail.attenteSecondes(cle(email)), parIp.attenteSecondes(cle(ip)));
        if (attente > 0) {
            throw new TropDeTentativesException(
                    "Trop de tentatives de connexion. Réessayez dans " + minutes(attente) + ".", attente);
        }
    }

    public void echec(String email, String ip) {
        parEmail.enregistrer(cle(email));
        parIp.enregistrer(cle(ip));
    }

    /** Une connexion réussie efface les échecs de l'e-mail (pas ceux de l'IP). */
    public void succes(String email) {
        parEmail.reinitialiser(cle(email));
    }

    private static String cle(String valeur) {
        return valeur == null ? "" : valeur.trim().toLowerCase(Locale.ROOT);
    }

    private static String minutes(long secondes) {
        long m = (secondes + 59) / 60;
        return m <= 1 ? "1 minute" : m + " minutes";
    }
}
