package org.projetweb.projetweb.service.rapport;

import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Ce que l'étape de la campagne permet sur les lignes de son année (même règles que {@code moveTo} et
 * {@code rowPermissions} du front) :
 * <ul>
 *   <li>préparation et clôture : aucune écriture ;</li>
 *   <li>soumettre : pendant la saisie ; pendant la revue, seulement une ligne rejetée ;</li>
 *   <li>valider, rejeter : pendant la saisie ou la revue ;</li>
 *   <li>retirer une ligne soumise : pendant la saisie ;</li>
 *   <li>créer une ligne (rubrique propre au rapport) : pendant la saisie ; modifier : pendant la saisie, ou
 *       pendant la revue si la ligne est rejetée.</li>
 * </ul>
 * Pour le cycle des données du site (WorkflowService), une année sans campagne n'est pas contrainte ; les
 * rubriques propres au rapport exigent une campagne.
 */
@Component
public class GardeCampagne {

    public static final String CODE = "ETAPE_CAMPAGNE";

    private final CampagneRapportRepository campagnes;

    public GardeCampagne(CampagneRapportRepository campagnes) {
        this.campagnes = campagnes;
    }

    public Optional<EtapeCampagne> etape(Integer annee) {
        return annee == null ? Optional.empty() : campagnes.findByAnnee(annee).map(CampagneRapport::getEtape);
    }

    public EtapeCampagne exigerEtape(Integer annee) {
        return etape(annee).orElseThrow(() -> new ResourceNotFoundException("Aucune campagne pour l'année " + annee + "."));
    }

    public void verifierSoumission(Integer annee, boolean rejetee) {
        etape(annee).ifPresent(e -> {
            fermee(e, annee);
            if (e == EtapeCampagne.REVUE && !rejetee) {
                refuser("Pendant la revue, seules les lignes rejetées peuvent être soumises à nouveau.");
            }
        });
    }

    public void verifierJugement(Integer annee) {
        etape(annee).ifPresent(e -> fermee(e, annee));
    }

    public void verifierRetrait(Integer annee) {
        etape(annee).ifPresent(e -> {
            fermee(e, annee);
            if (e != EtapeCampagne.SAISIE) refuser("Une ligne soumise ne peut être retirée que pendant la saisie.");
        });
    }

    public void verifierCreation(Integer annee) {
        EtapeCampagne e = exigerEtape(annee);
        fermee(e, annee);
        if (e != EtapeCampagne.SAISIE) refuser("Les nouvelles lignes ne sont acceptées que pendant la saisie.");
    }

    public void verifierEdition(Integer annee, boolean rejetee) {
        EtapeCampagne e = exigerEtape(annee);
        fermee(e, annee);
        if (e == EtapeCampagne.REVUE && !rejetee) {
            refuser("Pendant la revue, seules les lignes rejetées peuvent être corrigées.");
        }
    }

    public void verifierSuppression(Integer annee) {
        fermee(exigerEtape(annee), annee);
    }

    private void fermee(EtapeCampagne e, Integer annee) {
        if (e == EtapeCampagne.PREPARATION) {
            refuser("La campagne " + annee + " est en préparation : la saisie n'est pas encore ouverte.");
        }
        if (e == EtapeCampagne.CLOTUREE) {
            refuser("La campagne " + annee + " est clôturée : elle doit être rouverte par le directeur.");
        }
    }

    private static void refuser(String message) {
        throw new RegleRapportException(CODE, message);
    }
}
