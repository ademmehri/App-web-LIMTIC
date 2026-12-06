package org.projetweb.projetweb.exception;

/**
 * L'IA locale (Ollama) ne répond pas, dépasse le délai ou renvoie une réponse inexploitable.
 * Traduite en 503 : le reste du site continue de fonctionner, seule l'aide de l'IA manque.
 */
public class IaIndisponibleException extends RuntimeException {

    public static final String MESSAGE = "L'assistant IA est indisponible pour le moment. Réessayez dans quelques instants.";

    public IaIndisponibleException() {
        super(MESSAGE);
    }

    public IaIndisponibleException(String message) {
        super(message);
    }

    public IaIndisponibleException(Throwable cause) {
        super(MESSAGE, cause);
    }
}
