package org.projetweb.projetweb.runner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.Campagne;
import org.projetweb.projetweb.repository.CampagneRepository;
import org.projetweb.projetweb.repository.RapportFormRepository;
import org.projetweb.projetweb.service.RapportFormService;
import org.projetweb.projetweb.service.ReportService;
import org.projetweb.projetweb.repository.CompteRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.time.Year;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Données de démonstration du rapport d'activité : campagne de l'année en cours en phase de saisie,
 * rubriques attribuées, résumé (F2) et budget (F18) rédigés et validés. Idempotent : ne touche pas
 * à une campagne déjà créée à la main, et ne remplace jamais un formulaire existant.
 */
@Component
@Order(20)
@ConditionalOnProperty(name = "app.demo.charger-donnees", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class RapportDemoLoader implements CommandLineRunner {

    private final CompteRepository comptes;
    private final CampagneRepository campagnes;
    private final RapportFormRepository forms;
    private final ReportService reportService;
    private final RapportFormService formService;

    @Override
    public void run(String... args) {
        int annee = Year.now().getValue();
        Compte admin = comptes.findByRole(Role.ROLE_ADMIN).stream().findFirst().orElse(null);
        if (admin == null) {
            log.info("Rapport de demonstration : aucun compte administrateur, rien a faire.");
            return;
        }
        try {
            boolean creee = false;
            if (campagnes.findByAnnee(annee).isEmpty()) {
                reportService.creer(annee, admin);
                creee = true;
            }
            Campagne c = campagnes.findByAnnee(annee).orElseThrow();
            if (creee) {
                List<ReportService.RubReq> rubriques = new ArrayList<>();
                for (String code : ReportService.SECTIONS) {
                    boolean neant = List.of("F8", "F9", "F10", "F11").contains(code);
                    rubriques.add(new ReportService.RubReq(code,
                            neant ? null : new ReportService.Resp(("Administration " + code).trim(), null), neant));
                }
                reportService.parametres(annee, new ReportService.SettingsReq(
                        str(c.getOuverture()), str(c.getFinSaisie()), str(c.getFinRevue()),
                        str(c.getCloturePrevue()), str(c.getArreteBudget()), rubriques,
                        new ReportService.RelReq(false, List.of(7, 3, 1))), admin);
                reportService.changerStatut(annee, "SAISIE", "Ouverture de la démonstration", true, admin);
            }
            if (forms.findByAnneeAndCode(annee, "F2").isEmpty()) {
                formService.enregistrerResume(annee, Map.of(
                        "historique", "Le LIMTIC est un laboratoire de recherche en informatique, modélisation et traitement de l’information et de la connaissance, créé pour fédérer les équipes de l’ISI et de la FST.",
                        "thematiques", "Intelligence artificielle, imagerie médicale, recherche d’information, systèmes distribués et optimisation.",
                        "bilan", "L’année a vu l’inscription de nouveaux doctorants, plusieurs soutenances et la signature de conventions de partenariat.",
                        "soumettre", true), admin);
                valider(annee, "F2", admin);
            }
            if (forms.findByAnneeAndCode(annee, "F18").isEmpty()) {
                formService.enregistrerBudget(annee, Map.of("soumettre", true, "lignes", List.of(
                        ligne("Fonctionnement", 40000, 31500),
                        ligne("Équipement", 60000, 48200),
                        ligne("Missions et déplacements", 25000, 22750),
                        ligne("Publications et édition", 10000, 7400),
                        ligne("Manifestations scientifiques", 15000, 12100),
                        ligne("Autres", 5000, 2300))), admin);
                valider(annee, "F18", admin);
            }
            log.info("Rapport de demonstration {} pret (campagne, F2, F18).", annee);
        } catch (Exception e) {
            log.warn("Rapport de demonstration non charge : {}", e.getMessage());
        }
    }

    private void valider(int annee, String code, Compte admin) {
        try {
            reportService.changerEtat(annee, code, "VALIDE", null, admin);
        } catch (Exception e) {
            log.info("Formulaire {} laisse soumis : {}", code, e.getMessage());
        }
    }

    private static Map<String, Object> ligne(String rubrique, double alloue, double engage) {
        return Map.of("rubrique", rubrique, "alloue", alloue, "engage", engage);
    }

    private static String str(Object o) {
        return o == null ? null : o.toString();
    }
}
