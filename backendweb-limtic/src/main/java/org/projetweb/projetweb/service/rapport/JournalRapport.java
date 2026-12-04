package org.projetweb.projetweb.service.rapport;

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
import java.util.regex.Pattern;

/**
 * Journal du rapport, branché sur le journal d'audit (phase 6) : création et passage d'étape de campagne,
 * paramètres, reprise, « Néant », formulaires, lots, contrôles, génération, versions, téléchargements.
 * Les validations, rejets, soumissions et retraits d'une ligne sont journalisés par le {@code WorkflowService}
 * (une seule entrée par action) : les codes {@code LIGNE_*} ne sont ici que tracés dans les logs.
 */
@Component
public class JournalRapport {

    private static final Logger log = LoggerFactory.getLogger(JournalRapport.class);
    /** Identifiant d'une ligne du rapport : {@code doctorants-12}, {@code lignes-rapport-55}. */
    private static final Pattern ID_LIGNE = Pattern.compile("[a-z-]+-\\d+");

    private static final Map<String, String> LIBELLES = Map.ofEntries(
            Map.entry("CREATION", "Création"), Map.entry("MODIFICATION", "Modification"),
            Map.entry("SUPPRESSION", "Suppression"), Map.entry("PARAMETRES", "Paramètres de la campagne"),
            Map.entry("NEANT", "Rubrique « Néant »"), Map.entry("NEANT_RETIRE", "« Néant » retiré"),
            Map.entry("REOUVERTURE", "Réouverture de la campagne"), Map.entry("REPRISE", "Reprise des données N-1"),
            Map.entry("F2", "Résumé (F2)"), Map.entry("F18", "Budget (F18)"),
            Map.entry("VALIDATION_LOT", "Validation par lot"), Map.entry("REJET_LOT", "Rejet par lot"),
            Map.entry("CONTROLES", "Contrôles relancés"), Map.entry("CONTROLE_IGNORE", "Contrôle ignoré"),
            Map.entry("CONTROLE_RETABLI", "Contrôle rétabli"), Map.entry("GENERATION", "Génération"),
            Map.entry("GENERATION_ANNULEE", "Génération annulée"), Map.entry("VERSION_SIGNEE", "Version signée déposée"),
            Map.entry("VERSION_SIGNEE_RETIREE", "Version signée retirée"), Map.entry("ARCHIVAGE", "Version archivée"),
            Map.entry("DESARCHIVAGE", "Version désarchivée"), Map.entry("TELECHARGEMENT", "Téléchargement"),
            Map.entry("CORRESPONDANCES", "Correspondances des indexations"), Map.entry("EXPORT", "Export"));

    private final AuditService audit;

    /** Sans journal d'audit (tests unitaires) : ligne de log seulement. */
    public JournalRapport() {
        this(null);
    }

    @Autowired
    public JournalRapport(AuditService audit) {
        this.audit = audit;
    }

    public void enregistrer(String action, int annee, String objet, Compte auteur, String motif, boolean force) {
        enregistrer(action, annee, objet, auteur, motif, force, null, null);
    }

    /** Avec l'état avant / après (valeurs du formulaire), pour le détail du journal. */
    public void enregistrer(String action, int annee, String objet, Compte auteur, String motif, boolean force,
                            Object avant, Object apres) {
        String qui = auteur == null ? "systeme" : auteur.getEmail() + " (" + auteur.getRole() + ")";
        String m = motif == null || motif.isBlank() ? "" : " motif=\"" + motif.replaceAll("[\\r\\n]+", " ") + "\"";
        log.info("[RAPPORT] action={} annee={} objet={} auteur={}{}{}",
                action, annee, objet, qui, force ? " force=true" : "", m);
        if (audit == null || action.startsWith("LIGNE_")) return;
        try {
            audit.enregistrer(evenement(action, annee, objet, motif, force).par(auteur).avant(avant).apres(apres));
        } catch (RuntimeException e) {
            log.warn("Journal du rapport : {}", e.toString());
        }
    }

    static EvenementAudit evenement(String action, int annee, String objet, String motif, boolean force) {
        ActionAudit a = switch (action) {
            case "CREATION" -> ActionAudit.CREATION;
            case "MODIFICATION", "F2", "F18" -> ActionAudit.MODIFICATION;
            case "SUPPRESSION" -> ActionAudit.SUPPRESSION;
            case "GENERATION", "GENERATION_ANNULEE" -> ActionAudit.GENERATION;
            case "TELECHARGEMENT" -> ActionAudit.TELECHARGEMENT;
            case "EXPORT" -> ActionAudit.EXPORT;
            case "IMPORT" -> ActionAudit.IMPORT;
            case "PARAMETRES", "CORRESPONDANCES" -> ActionAudit.PARAMETRES;
            default -> ActionAudit.RAPPORT; // étapes, réouverture, reprise, « Néant », lots, contrôles, versions
        };
        boolean ligne = objet != null && ID_LIGNE.matcher(objet).matches();
        TypeAudit type = ligne ? TypeAudit.deCategorie(objet.substring(0, objet.lastIndexOf('-'))) : TypeAudit.RAPPORT;
        String quoi = action.startsWith("ETAPE_") ? "Campagne : étape " + action.substring(6)
                : LIBELLES.getOrDefault(action, action);
        String libelle = (annee > 0 ? "Rapport d'activité " + annee + " · " : "Rapport d'activité · ") + quoi
                + (objet == null || objet.isBlank() || objet.equals("campagne") ? "" : " · " + objet);
        String mf = force ? (motif == null || motif.isBlank() ? "Passage forcé" : "Passage forcé : " + motif) : motif;
        // Une suppression ne marque « supprimé » que l'élément lui-même, jamais toute la campagne.
        Object element = ligne ? objet : annee > 0 && a != ActionAudit.SUPPRESSION ? annee : null;
        return EvenementAudit.de(a, type, element, libelle).motif(mf);
    }

    /** « Prénom Nom » (jamais l'e-mail s'il y a un nom). */
    public static String nomAffiche(Compte c) {
        return AuditService.nom(c);
    }
}
