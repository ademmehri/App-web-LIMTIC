package org.projetweb.projetweb.exception;

public class PublicationIntrouvableException extends RuntimeException {
    public PublicationIntrouvableException(Long id) {
        super("Publication introuvable avec l'identifiant : " + id);
    }
}