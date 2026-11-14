package org.projetweb.projetweb.exception;

// ─── Compte déjà existant ──────────────────────────────────────────────────────
public class CompteDejaExistantException extends RuntimeException {
    public CompteDejaExistantException(String message) {
        super(message);
    }
}
