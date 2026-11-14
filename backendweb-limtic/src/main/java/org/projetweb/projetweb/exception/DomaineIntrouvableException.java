package org.projetweb.projetweb.exception;


import java.util.List;

public class DomaineIntrouvableException extends RuntimeException {

    private final List<Long> idsInvalides;

    public DomaineIntrouvableException(List<Long> idsInvalides) {
        super("Les domaines suivants sont introuvables : " + idsInvalides);
        this.idsInvalides = idsInvalides;
    }

    public List<Long> getIdsInvalides() { return idsInvalides; }
}
