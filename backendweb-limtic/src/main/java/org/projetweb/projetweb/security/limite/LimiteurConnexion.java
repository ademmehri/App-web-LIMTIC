package org.projetweb.projetweb.security.limite;

import org.projetweb.projetweb.exception.TropDeTentativesException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limitation des tentatives de connexion (BUG-35) :
 * <ul>
 *   <li>par couple IP + e-mail : 5 échecs en 15 minutes bloquent ce couple ;</li>
 *   <li>par IP, plus large : 30 échecs en 15 minutes (le NAT de l'institut regroupe de nombreux postes) bloquent
 *       les nouveaux couples de cette IP ;</li>
 *   <li>une connexion réussie remet à zéro le compteur du couple et le marque « connu » : un couple connu n'est
 *       jamais bloqué par les échecs d'autres comptes depuis la même IP (seulement par ses propres échecs).</li>
 * </ul>
 * Refus : 429 avec le délai d'attente (Retry-After).
 */
@Component
public class LimiteurConnexion {

    /** Durée pendant laquelle un couple qui s'est connecté avec succès reste « connu ». */
    static final Duration MEMOIRE_SUCCES = Duration.ofDays(30);

    private final FenetreGlissante parCouple;
    private final FenetreGlissante parIp;
    private final Clock horloge;
    private final Map<String, Instant> connus = new ConcurrentHashMap<>();

    @Autowired
    public LimiteurConnexion(
            @Value("${app.securite.connexion.max-echecs:5}") int maxEchecs,
            @Value("${app.securite.connexion.max-echecs-ip:30}") int maxEchecsIp,
            @Value("${app.securite.connexion.fenetre-minutes:15}") int fenetreMinutes) {
        this(maxEchecs, maxEchecsIp, Duration.ofMinutes(fenetreMinutes), Clock.systemUTC());
    }

    /** Limites par défaut de l'IP (30) : constructeur des tests existants. */
    public LimiteurConnexion(int maxEchecs, int fenetreMinutes) {
        this(maxEchecs, 30, Duration.ofMinutes(fenetreMinutes), Clock.systemUTC());
    }

    LimiteurConnexion(int maxEchecs, Duration fenetre, Clock horloge) {
        this(maxEchecs, 30, fenetre, horloge);
    }

    LimiteurConnexion(int maxEchecs, int maxEchecsIp, Duration fenetre, Clock horloge) {
        this.parCouple = new FenetreGlissante(maxEchecs, fenetre, horloge);
        this.parIp = new FenetreGlissante(maxEchecsIp, fenetre, horloge);
        this.horloge = horloge;
    }

    /** Lève 429 si le couple a atteint sa limite, ou si l'IP a atteint la sienne pour un couple inconnu. */
    public void verifier(String email, String ip) {
        String couple = couple(email, ip);
        long attente = parCouple.attenteSecondes(couple);
        if (attente == 0 && !connu(couple)) attente = parIp.attenteSecondes(cle(ip));
        if (attente > 0) {
            throw new TropDeTentativesException(
                    "Trop de tentatives de connexion. Réessayez dans " + minutes(attente) + ".", attente);
        }
    }

    public void echec(String email, String ip) {
        parCouple.enregistrer(couple(email, ip));
        parIp.enregistrer(cle(ip));
    }

    /** Connexion réussie : compteur du couple remis à zéro, couple mémorisé comme connu. */
    public void succes(String email, String ip) {
        String couple = couple(email, ip);
        parCouple.reinitialiser(couple);
        connus.put(couple, horloge.instant());
        if (connus.size() > 50_000) purgerConnus();
    }

    private boolean connu(String couple) {
        Instant t = connus.get(couple);
        if (t == null) return false;
        if (t.plus(MEMOIRE_SUCCES).isBefore(horloge.instant())) {
            connus.remove(couple);
            return false;
        }
        return true;
    }

    private void purgerConnus() {
        Instant limite = horloge.instant().minus(MEMOIRE_SUCCES);
        connus.entrySet().removeIf(e -> e.getValue().isBefore(limite));
    }

    private static String couple(String email, String ip) {
        return cle(ip) + "|" + cle(email);
    }

    private static String cle(String valeur) {
        return valeur == null ? "" : valeur.trim().toLowerCase(Locale.ROOT);
    }

    private static String minutes(long secondes) {
        long m = (secondes + 59) / 60;
        return m <= 1 ? "1 minute" : m + " minutes";
    }
}
