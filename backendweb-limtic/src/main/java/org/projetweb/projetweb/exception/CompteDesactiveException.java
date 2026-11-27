package org.projetweb.projetweb.exception;

/** Connexion d'un compte désactivé (mot de passe correct) : 403 { "code": "COMPTE_DESACTIVE" }. */
public class CompteDesactiveException extends RuntimeException {
    public CompteDesactiveException() {
        super("Ce compte est désactivé. Contactez l'administrateur du laboratoire.");
    }
}
