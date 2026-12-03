package org.projetweb.projetweb.exception;

/** Étend ResourceNotFoundException : le GlobalExceptionHandler existant la renvoie en 404. */
public class PublicationIntrouvableException extends ResourceNotFoundException {
    public PublicationIntrouvableException(Long id) {
        super("Publication", id);
    }
}
