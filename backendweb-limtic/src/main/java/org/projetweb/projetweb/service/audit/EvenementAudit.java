package org.projetweb.projetweb.service.audit;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;

/**
 * Ce qu'un service métier transmet au journal. Tout est facultatif sauf l'action et le type ;
 * {@code avant} / {@code apres} : DTO ou Map (clés = champs des formulaires), nettoyés avant l'écriture.
 * Sans {@code acteur}, le compte connecté est utilisé (sinon « Système »).
 */
public record EvenementAudit(ActionAudit action, TypeAudit type, Object elementId, String libelle, String motif,
                             Object avant, Object apres, String fichier, Integer lignes, Compte acteur,
                             OrigineAudit origine) {

    public static EvenementAudit de(ActionAudit action, TypeAudit type, Object elementId, String libelle) {
        return new EvenementAudit(action, type, elementId, libelle, null, null, null, null, null, null, null);
    }

    public EvenementAudit motif(String m) {
        return new EvenementAudit(action, type, elementId, libelle, m, avant, apres, fichier, lignes, acteur, origine);
    }

    public EvenementAudit avant(Object a) {
        return new EvenementAudit(action, type, elementId, libelle, motif, a, apres, fichier, lignes, acteur, origine);
    }

    public EvenementAudit apres(Object a) {
        return new EvenementAudit(action, type, elementId, libelle, motif, avant, a, fichier, lignes, acteur, origine);
    }

    public EvenementAudit fichier(String nom, Integer nbLignes) {
        return new EvenementAudit(action, type, elementId, libelle, motif, avant, apres, nom, nbLignes, acteur, origine);
    }

    public EvenementAudit par(Compte c) {
        return new EvenementAudit(action, type, elementId, libelle, motif, avant, apres, fichier, lignes, c, origine);
    }

    public EvenementAudit origine(OrigineAudit o) {
        return new EvenementAudit(action, type, elementId, libelle, motif, avant, apres, fichier, lignes, acteur, o);
    }
}
