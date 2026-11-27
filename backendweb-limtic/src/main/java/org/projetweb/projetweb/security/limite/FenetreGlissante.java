package org.projetweb.projetweb.security.limite;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Compteur d'événements par clé sur une fenêtre glissante, en mémoire (aucune dépendance).
 * Sert à la limitation des tentatives de connexion et au débit des appels à l'IA.
 * Les clés expirées sont purgées régulièrement pour borner la mémoire.
 */
public class FenetreGlissante {

    private static final int PURGE_TOUS_LES = 500;

    private final int maximum;
    private final Duration duree;
    private final Clock horloge;
    private final Map<String, Deque<Instant>> evenements = new ConcurrentHashMap<>();
    private final AtomicInteger appels = new AtomicInteger();

    public FenetreGlissante(int maximum, Duration duree, Clock horloge) {
        if (maximum < 1) throw new IllegalArgumentException("maximum doit être ≥ 1");
        this.maximum = maximum;
        this.duree = duree;
        this.horloge = horloge;
    }

    /** Secondes d'attente avant le prochain événement autorisé pour cette clé (0 si autorisé). */
    public long attenteSecondes(String cle) {
        Deque<Instant> file = evenements.get(cle);
        if (file == null) return 0;
        synchronized (file) {
            Instant maintenant = horloge.instant();
            nettoyer(file, maintenant);
            if (file.size() < maximum) return 0;
            return attente(file, maintenant);
        }
    }

    /** Enregistre un événement pour la clé. */
    public void enregistrer(String cle) {
        purgerDeTempsEnTemps();
        Deque<Instant> file = evenements.computeIfAbsent(cle, k -> new ArrayDeque<>());
        synchronized (file) {
            Instant maintenant = horloge.instant();
            nettoyer(file, maintenant);
            file.addLast(maintenant);
            while (file.size() > maximum) file.pollFirst();
        }
    }

    /** Si la clé est sous la limite, enregistre l'événement et renvoie 0 ; sinon renvoie l'attente en secondes. */
    public long tenter(String cle) {
        purgerDeTempsEnTemps();
        Deque<Instant> file = evenements.computeIfAbsent(cle, k -> new ArrayDeque<>());
        synchronized (file) {
            Instant maintenant = horloge.instant();
            nettoyer(file, maintenant);
            if (file.size() >= maximum) return attente(file, maintenant);
            file.addLast(maintenant);
            return 0;
        }
    }

    public void reinitialiser(String cle) {
        evenements.remove(cle);
    }

    int nombreDeCles() {
        return evenements.size();
    }

    /** Secondes, arrondies au supérieur, jusqu'à l'expiration du plus ancien événement. */
    private long attente(Deque<Instant> file, Instant maintenant) {
        long ms = Duration.between(maintenant, file.peekFirst().plus(duree)).toMillis();
        return Math.max(1, (ms + 999) / 1000);
    }

    private void nettoyer(Deque<Instant> file, Instant maintenant) {
        Instant limite = maintenant.minus(duree);
        while (!file.isEmpty() && !file.peekFirst().isAfter(limite)) file.pollFirst();
    }

    private void purgerDeTempsEnTemps() {
        if (appels.incrementAndGet() % PURGE_TOUS_LES != 0) return;
        Instant maintenant = horloge.instant();
        evenements.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                nettoyer(e.getValue(), maintenant);
                return e.getValue().isEmpty();
            }
        });
    }
}
