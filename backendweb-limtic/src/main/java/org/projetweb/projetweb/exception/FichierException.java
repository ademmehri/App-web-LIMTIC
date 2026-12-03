package org.projetweb.projetweb.exception;

/** Étend IllegalArgumentException : les handlers existants la renvoient en 400 au lieu de 500. */
public class FichierException extends IllegalArgumentException {
    public FichierException(String message) {
        super(message);
    }
}
