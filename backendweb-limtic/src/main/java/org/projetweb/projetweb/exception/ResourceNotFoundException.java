package org.projetweb.projetweb.exception;



public class ResourceNotFoundException extends RuntimeException {

    private final String ressource;
    private final Object valeur;

    public ResourceNotFoundException(String ressource, Object valeur) {
        super(ressource + " introuvable avec l'identifiant : " + valeur);
        this.ressource = ressource;
        this.valeur = valeur;
    }

    public ResourceNotFoundException(String message) {
        super(message);
        this.ressource = null;
        this.valeur = null;
    }

    public String getRessource() { return ressource; }
    public Object getValeur() { return valeur; }
}
