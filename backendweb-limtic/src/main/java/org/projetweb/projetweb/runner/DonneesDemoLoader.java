package org.projetweb.projetweb.runner;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.projetweb.projetweb.dto.ChercheurDtos.CreationChercheurRequest;
import org.projetweb.projetweb.dto.DomaineDtos.CreationDomaineRequest;
import org.projetweb.projetweb.dto.MembreDtos.*;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.repository.*;
import org.projetweb.projetweb.service.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@ConditionalOnProperty(name = "app.demo.charger-donnees", havingValue = "true")
@Order(Ordered.LOWEST_PRECEDENCE) // après le premier administrateur (PremierAdministrateurInitializer)
@RequiredArgsConstructor
@Slf4j
public class DonneesDemoLoader implements CommandLineRunner {

    private static final String EMAIL_TEMOIN = "karim.bensalah@demo.limtic.tn";
    private static final String MOT_DE_PASSE_DEMO = "Demo12345!";

    private final CompteRepository compteRepository;
    private final ChercheurRepository chercheurRepository;
    private final DomaineRepository domaineRepository;
    private final EtablissementRepository etablissementRepository;
    private final TheseRepository theseRepository;
    private final MasterSoutenuRepository masterSoutenuRepository;
    private final EtablissementService etablissementService;
    private final DomaineService domaineService;
    private final ChercheurService chercheurService;
    private final DoctorantService doctorantService;
    private final MasterienService masterienService;
    private final CadreEquivalentService cadreService;
    private final TheseService theseService;
    private final WorkflowService workflowService;
    private final CompteAdminService compteAdminService;
    private final DonneesDemoContenu contenu;

    private final Compte acteurSysteme = Compte.builder()
            .email("systeme@demo.limtic.tn").role(Role.ROLE_ADMIN).build();

    @Override
    public void run(String... args) {
        if (compteRepository.existsByEmail(EMAIL_TEMOIN)) {
            log.info("Donnees de demonstration deja presentes : rien a faire.");
            return;
        }
        log.info("Chargement des donnees de demonstration (personnes et CIN fictifs)...");

        // ── Referentiels : les trois axes de la demonstration (noms sans virgule) ──
        Long isi = etablissement("ISI El Manar", "Université de Tunis El Manar", "Ariana");
        Long fst = etablissement("Faculté des Sciences de Tunis", "Université de Tunis El Manar", "Tunis");

        Long modelisation = axe("Modélisation et optimisation des problèmes informatiques",
                "Modèles formels, optimisation et systèmes distribués.",
                "optimisation, métaheuristiques, modélisation, systèmes distribués, cloud");
        Long imagerie = axe("Imagerie et extraction des connaissances",
                "Reconnaissance de la parole, imagerie médicale et fouille de connaissances.",
                "segmentation, imagerie médicale, reconnaissance de la parole, extraction de connaissances");
        Long ia = axe("Intelligence artificielle",
                "Apprentissage automatique, apprentissage profond et indexation d'information multi-source.",
                "apprentissage automatique, réseaux de neurones, deep learning, graphes, indexation, recherche d'information, résumé automatique");

        // ── Chercheurs (le premier devient directeur seulement s'il n'y en a pas) ──
        boolean directeurLibre = chercheurRepository.findFirstByDirecteurTrue().isEmpty();
        Long c1 = chercheur("Ben Salah", "Karim", EMAIL_TEMOIN, "+21670000001", "90000001",
                "Professeur d'Enseignement Supérieur", "Vision par ordinateur", "B-101", isi, ia, directeurLibre);
        Long c2 = chercheur("Trabelsi", "Leila", "leila.trabelsi@demo.limtic.tn", "+21670000002", "90000002",
                "Maître de Conférences", "Imagerie médicale", "B-102", isi, imagerie, false);
        Long c3 = chercheur("Gharbi", "Mehdi", "mehdi.gharbi@demo.limtic.tn", "+21670000003", "90000003",
                "Maître Assistant", "Systèmes distribués", "B-103", isi, modelisation, false);
        Long c4 = chercheur("Jlassi", "Sonia", "sonia.jlassi@demo.limtic.tn", "+21670000004", "90000004",
                "Maître de Conférences", "Recherche d'information", "B-104", fst, ia, false);
        Long c5 = chercheur("Hamdi", "Walid", "walid.hamdi@demo.limtic.tn", "+21670000005", "90000005",
                "Maître Assistant", "Apprentissage automatique", "B-105", isi, ia, false);
        Long c6 = chercheur("Mejri", "Nadia", "nadia.mejri@demo.limtic.tn", "+21670000006", "90000006",
                "Technologue", "Ingénierie logicielle", "B-106", fst, modelisation, false);
        Long c7 = chercheur("Ferchichi", "Anis", "anis.ferchichi@demo.limtic.tn", "+21670000007", "90000007",
                "Maître Assistant", "Indexation multimédia", "B-107", isi, ia, false);
        Long c8 = chercheur("Dridi", "Amira", "amira.dridi@demo.limtic.tn", "+21670000008", "90000008",
                "Maître de Conférences", "Recherche opérationnelle", "B-108", fst, modelisation, false);

        // ── Doctorants ────────────────────────────────────────────────────
        DoctorantAdminDto d1 = doctorantService.creer(new DoctorantRequest("Haddad", "Slim", "91000001", isi,
                "Segmentation d'images médicales par apprentissage profond", List.of(c1), null, 2023,
                StatutDoctorant.EN_COURS, null, null, ia, null));
        validerFormulaire("doctorants", d1.id());

        DoctorantAdminDto d2 = doctorantService.creer(new DoctorantRequest("Zouari", "Ines", "91000002", isi,
                "Recommandation de médicaments par réseaux de graphes", List.of(c2, c5), null, 2022,
                StatutDoctorant.SOUTENU, LocalDate.of(2026, 3, 20), "Très honorable", ia, null));
        validerFormulaire("doctorants", d2.id());
        // la these creee automatiquement : on la complete puis on la valide
        theseRepository.findAll().stream()
                .filter(t -> t.getDoctorant() != null && t.getDoctorant().getId().equals(d2.id()))
                .findFirst().ifPresent(t -> {
                    theseService.modifier(t.getId(), new TheseRequest(
                            "Recommandation de médicaments par réseaux de graphes",
                            null, null, null, null, null, null, null));
                    validerFormulaire("theses", t.getId());
                });

        DoctorantAdminDto d3 = doctorantService.creer(new DoctorantRequest("Karray", "Omar", "91000003", isi,
                "Chiffrement léger pour l'Internet des objets", List.of(c3), null, 2024,
                StatutDoctorant.EN_COURS, null, null, modelisation, null));
        validerFormulaire("doctorants", d3.id());

        DoctorantAdminDto d4 = doctorantService.creer(new DoctorantRequest("Mzoughi", "Sarra", "91000004", fst,
                "Reconnaissance de la parole en dialecte tunisien", List.of(c2), null, 2023,
                StatutDoctorant.EN_COURS, null, null, imagerie, null));
        validerFormulaire("doctorants", d4.id());

        DoctorantAdminDto d5 = doctorantService.creer(new DoctorantRequest("Sassi", "Youssef", "91000005", isi,
                "Apprentissage fédéré pour les données de santé", List.of(c5, c1), null, 2024,
                StatutDoctorant.EN_COURS, null, null, ia, null));
        validerFormulaire("doctorants", d5.id());

        DoctorantAdminDto d6 = doctorantService.creer(new DoctorantRequest("Naceur", "Mariem", "91000006", fst,
                "Évaluation des moteurs de recherche documentaire", List.of(c4), null, 2025,
                StatutDoctorant.EN_COURS, null, null, ia, null));
        validerFormulaire("doctorants", d6.id());

        // ── Mastériens ────────────────────────────────────────────────────
        MasterienAdminDto m1 = masterienService.creer(new MasterienRequest("Ben Youssef", "Rim", "92000001", fst,
                "Résumé automatique de textes scientifiques", List.of(c4), "2025-2026", 2024,
                StatutMasterien.DIPLOME, LocalDate.of(2026, 7, 8), "Bien", ia, null));
        validerFormulaire("masteriens", m1.id());
        masterSoutenuRepository.findAll().stream()
                .filter(ms -> ms.getEtudiant() != null && ms.getEtudiant().getId().equals(m1.id()))
                .findFirst().ifPresent(ms -> validerFormulaire("masters-soutenus", ms.getId()));

        MasterienAdminDto m2 = masterienService.creer(new MasterienRequest("Cherif", "Aymen", "92000002", isi,
                "Détection de fraudes par graphes", List.of(c3), "2025-2026", 2025,
                StatutMasterien.EN_COURS, null, null, ia, null));
        validerFormulaire("masteriens", m2.id());

        MasterienAdminDto m3 = masterienService.creer(new MasterienRequest("Bouazizi", "Amine", "92000003", isi,
                "Débruitage d'images échographiques", List.of(c2), "2025-2026", 2025,
                StatutMasterien.EN_COURS, null, null, imagerie, null));
        validerFormulaire("masteriens", m3.id());

        MasterienAdminDto m4 = masterienService.creer(new MasterienRequest("Tlili", "Yasmine", "92000004", fst,
                "Routage de véhicules électriques par essaims particulaires", List.of(c8), "2025-2026", 2025,
                StatutMasterien.EN_COURS, null, null, modelisation, null));
        validerFormulaire("masteriens", m4.id());

        // ── Cadres equivalents assistant ──────────────────────────────────
        CadreAdminDto k1 = cadreService.creer(new CadreRequest("Mansouri", "Hela", "93000001", isi,
                "Post-doctorant", LocalDate.of(2025, 1, 1), null, null));
        validerFormulaire("cadres", k1.id());
        CadreAdminDto k2 = cadreService.creer(new CadreRequest("Riahi", "Fares", "93000002", fst,
                "Assistant contractuel", LocalDate.of(2024, 9, 1), null, null));
        validerFormulaire("cadres", k2.id());

        // ── Directeur : le compte lie a la fiche « directeur » recoit ROLE_DIRECTEUR ──
        Compte directeur = compteRepository.findByEmail(EMAIL_TEMOIN).orElseThrow();
        if (directeurLibre && !compteRepository.existsByRoleAndActifTrue(Role.ROLE_DIRECTEUR)) {
            compteAdminService.changerRole(directeur.getId(), Role.ROLE_DIRECTEUR.name(), acteurSysteme);
            directeur = compteRepository.findByEmail(EMAIL_TEMOIN).orElseThrow();
        }

        // ── Contenu du site : publications, projets, evenements, actualites, documents, campagne ──
        Map<String, DonneesDemoContenu.Personne> personnes = new HashMap<>();
        personne(personnes, "bensalah", c1, "Karim", "Ben Salah", false);
        personne(personnes, "trabelsi", c2, "Leila", "Trabelsi", false);
        personne(personnes, "gharbi", c3, "Mehdi", "Gharbi", false);
        personne(personnes, "jlassi", c4, "Sonia", "Jlassi", false);
        personne(personnes, "hamdi", c5, "Walid", "Hamdi", false);
        personne(personnes, "mejri", c6, "Nadia", "Mejri", false);
        personne(personnes, "ferchichi", c7, "Anis", "Ferchichi", false);
        personne(personnes, "dridi", c8, "Amira", "Dridi", false);
        personne(personnes, "haddad", d1.id(), "Slim", "Haddad", true);
        personne(personnes, "zouari", d2.id(), "Ines", "Zouari", true);
        personne(personnes, "karray", d3.id(), "Omar", "Karray", true);
        personne(personnes, "mzoughi", d4.id(), "Sarra", "Mzoughi", true);
        personne(personnes, "sassi", d5.id(), "Youssef", "Sassi", true);
        personne(personnes, "naceur", d6.id(), "Mariem", "Naceur", true);
        contenu.charger(new DonneesDemoContenu.Membres(
                Map.of("modelisation", modelisation, "imagerie", imagerie, "ia", ia), personnes, directeur));

        log.info("Donnees de demonstration chargees. Comptes chercheurs : *@demo.limtic.tn / {}", MOT_DE_PASSE_DEMO);
    }

    // ─── Aides ─────────────────────────────────────────────────────────────

    private static void personne(Map<String, DonneesDemoContenu.Personne> m, String cle, Long id, String prenom,
                                 String nom, boolean doctorant) {
        m.put(cle, new DonneesDemoContenu.Personne(id, prenom, nom, doctorant));
    }

    private Long etablissement(String nom, String universite, String ville) {
        return etablissementRepository.findByNomIgnoreCase(nom)
                .orElseGet(() -> etablissementService.creer(new EtablissementRequest(nom, universite, ville)))
                .getId();
    }

    private Long axe(String nom, String description, String pourClassement) {
        return domaineRepository.findByNom(nom).map(Domaine::getId)
                .orElseGet(() -> domaineService.creerDomaine(CreationChercheurFactory.axe(nom, description,
                        pourClassement)).getId());
    }

    private Long chercheur(String nom, String prenom, String email, String tel, String cin, String grade,
                           String specialite, String bureau, Long etab, Long axe, boolean directeur) {
        Chercheur c = chercheurService.creerChercheur(CreationChercheurRequest.builder()
                .nom(nom).prenom(prenom).email(email).motDePasse(MOT_DE_PASSE_DEMO)
                .telephone(tel).institution("ISI El Manar").domaineIds(List.of(axe))
                .grade(grade).specialite(specialite).bureau(bureau).etablissementId(etab)
                .dateEntree(LocalDate.of(2015, 9, 1)).cin(cin)
                .directeur(directeur ? Boolean.TRUE : null)
                .build());
        validerFormulaire("chercheurs", c.getId());
        return c.getId();
    }

    private void validerFormulaire(String categorie, Long id) {
        try {
            workflowService.soumettre(categorie, id, acteurSysteme);
            workflowService.valider(categorie, id, acteurSysteme);
        } catch (RuntimeException e) {
            log.warn("Demo : {} #{} laisse en brouillon ({})", categorie, id, e.getMessage());
        }
    }

    /** Petite fabrique pour garder la creation d'axe lisible. */
    private static final class CreationChercheurFactory {
        static CreationDomaineRequest axe(String nom, String description, String pourClassement) {
            return CreationDomaineRequest.builder().nom(nom).description(description)
                    .descriptionPourClassement(pourClassement).build();
        }
    }
}