package org.projetweb.projetweb.exception;

/** Limite de tentatives ou de débit atteinte : 429 avec l'en-tête Retry-After. */
public class TropDeTentativesException extends RuntimeException {

    private final long attenteSecondes;

    public TropDeTentativesException(String message, long attenteSecondes) {
        super(message);
        this.attenteSecondes = Math.max(1, attenteSecondes);
    }

    public long getAttenteSecondes() {
        return attenteSecondes;
    }
}
