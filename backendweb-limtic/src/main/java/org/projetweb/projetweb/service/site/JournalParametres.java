package org.projetweb.projetweb.service.site;

import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Journal des paramètres du site (entité PARAMETRES), branché sur le journal d'audit (phase 6) sans changer
 * les appels (action, groupe, auteur, motif). Une modification devient l'action {@code PARAMETRES}.
 */
@Component
public class JournalParametres {

    private static final Logger log = LoggerFactory.getLogger(JournalParametres.class);

    public enum Action { CREATION, MODIFICATION, SUPPRESSION, VALIDATION }

    private static final Map<String, String> GROUPES = Map.of(
            "identite", "Identité du laboratoire", "seo", "Référencement (SEO)", "contact", "Coordonnées du laboratoire",
            "reseaux", "Réseaux sociaux", "fichiers", "Logos et images du site", "laboratoire", "Présentation du laboratoire",
            "directeur", "Page du directeur", "pages-legales/complements", "Pages légales : compléments");

    private final AuditService audit;

    /** Sans journal d'audit (tests unitaires) : ligne de log seulement. */
    public JournalParametres() {
        this(null);
    }

    @Autowired
    public JournalParametres(AuditService audit) {
        this.audit = audit;
    }

    public void enregistrer(Action action, String groupe, Compte auteur, String motif) {
        enregistrer(action, groupe, auteur, motif, null, null);
    }

    public void enregistrer(Action action, String groupe, Compte auteur, String motif, Object avant, Object apres) {
        String qui = auteur == null ? "systeme" : auteur.getEmail() + " (" + auteur.getRole() + ")";
        log.info("[PARAMETRES] action={} groupe={} auteur={}{}", action, groupe, qui,
                motif == null || motif.isBlank() ? "" : " motif=\"" + motif.replaceAll("[\\r\\n]+", " ") + "\"");
        if (audit == null) return;
        try {
            audit.enregistrer(evenement(action, groupe, motif).par(auteur).avant(avant).apres(apres));
        } catch (RuntimeException e) {
            log.warn("Journal des paramètres : {}", e.toString());
        }
    }

    static EvenementAudit evenement(Action action, String groupe, String motif) {
        ActionAudit a = switch (action) {
            case CREATION -> ActionAudit.CREATION;
            case MODIFICATION -> ActionAudit.PARAMETRES;
            case SUPPRESSION -> ActionAudit.SUPPRESSION;
            case VALIDATION -> ActionAudit.VALIDATION;
        };
        String libelle = GROUPES.getOrDefault(groupe, groupe.startsWith("pages-legales/")
                ? "Page légale : " + groupe.substring("pages-legales/".length()) : groupe);
        if ("fichiers".equals(groupe) && motif != null) libelle += " · " + motif;
        // Suppression d'un fichier : le groupe existe toujours (pas d'identifiant, rien n'est marqué supprimé).
        Object element = action == Action.SUPPRESSION ? null : groupe;
        return EvenementAudit.de(a, TypeAudit.PARAMETRES, element, libelle).motif("fichiers".equals(groupe) ? null : motif);
    }

    /** « Prénom Nom » pour l'historique affiché (jamais l'e-mail). */
    public static String nomAffiche(Compte c) {
        if (c == null) return null;
        String nom = ((c.getPrenom() == null ? "" : c.getPrenom()) + " " + (c.getNom() == null ? "" : c.getNom())).trim();
        return nom.isEmpty() ? null : nom;
    }
}
