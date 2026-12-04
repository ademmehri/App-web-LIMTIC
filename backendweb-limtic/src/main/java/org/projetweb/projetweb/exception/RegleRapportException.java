package org.projetweb.projetweb.exception;

import lombok.Getter;

/**
 * Action refusée par une règle du rapport d'activité (étape de la campagne, passage d'étape, état d'une
 * ligne) : réponse 409 avec un code stable et, pour un passage d'étape, les conditions non remplies.
 */
@Getter
public class RegleRapportException extends RuntimeException {

    private final String code;
    /** Détail facultatif renvoyé tel quel (ex. conditions de passage). */
    private final transient Object details;

    public RegleRapportException(String code, String message) {
        this(code, message, null);
    }

    public RegleRapportException(String code, String message, Object details) {
        super(message);
        this.code = code;
        this.details = details;
    }
}
