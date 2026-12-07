package org.projetweb.projetweb.service.rapport;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.*;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Progression;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.StatutChercheur;
import org.projetweb.projetweb.model.enums.StatutDoctorant;
import org.projetweb.projetweb.model.enums.StatutMasterien;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.rapport.*;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.rapport.LignesRapportService.Source;
import org.projetweb.projetweb.service.rapport.controles.ControleRapport;
import org.projetweb.projetweb.service.rapport.controles.ControlesRapportService;
import org.projetweb.projetweb.service.rapport.recapitulatif.RecapitulatifService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Predicate;

/** Campagnes du rapport : création, paramètres, passages d'étape, clôture, réouverture, reprise N-1. */
@Service
@Transactional
public class CampagneService {

    @PersistenceContext
    private EntityManager em;

    private final CampagneRapportRepository campagnes;
    private final LignesRapportService lignes;
    private final ControlesRapportService controles;
    private final RecapitulatifService recapitulatif;
    private final WorkflowService workflow;
    private final HistoriqueLignes historique;
    private final JournalRapport journal;
    private final Clock horloge;

    public CampagneService(CampagneRapportRepository campagnes, LignesRapportService lignes,
                           ControlesRapportService controles, RecapitulatifService recapitulatif,
                           WorkflowService workflow, HistoriqueLignes historique,
                           JournalRapport journal, Optional<Clock> horloge) {
        this.campagnes = campagnes;
        this.lignes = lignes;
        this.controles = controles;
        this.recapitulatif = recapitulatif;
        this.workflow = workflow;
        this.historique = historique;
        this.journal = journal;
        this.horloge = horloge.orElse(Clock.systemDefaultZone());
    }

    /**
     * Lignes, compteurs, récapitulatif et contrôles bloquants d'une année, calculés ensemble ;
     * {@code analyse} : contexte des contrôles (avec les valeurs du récapitulatif et les valeurs N-1).
     */
    public record Etat(CampagneRapport campagne, Map<String, List<Source>> lignes, List<Progression> sections,
                       ControleRapport.Contexte analyse, long bloquants) {}

    private org.projetweb.projetweb.repository.rapport.RapportVersionRepository versionsRapport;

    /** Versions générées (phase 5) : « versionFinale » du détail. Facultatif pour les tests. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setVersionsRapport(org.projetweb.projetweb.repository.rapport.RapportVersionRepository versionsRapport) {
        this.versionsRapport = versionsRapport;
    }

    /** Dernière version finale générée : conservée même après une réouverture. */
    private VersionFinale versionFinale(int annee) {
        if (versionsRapport == null) return null;
        return versionsRapport.findFirstByAnneeAndNatureOrderByNumeroDesc(annee,
                        org.projetweb.projetweb.model.rapport.RapportVersion.Nature.FINALE)
                .map(v -> new VersionFinale(v.getId(), v.getDate())).orElse(null);
    }

    // ─── Lecture ───────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Campagne> liste() {
        return campagnes.findAllByOrderByAnneeDesc().stream().map(CampagneService::resume).toList();
    }

    @Transactional(readOnly = true)
    public CampagneDetail detail(int annee) {
        return detail(exiger(annee));
    }

    public Etat etat(int annee, Compte moi) {
        CampagneRapport c = exiger(annee);
        Map<String, List<Source>> toutes = lignes.toutes(annee);
        LignesRapportService.Contexte ctx = lignes.contexte(annee, moi);
        List<Progression> sections = new ArrayList<>();
        toutes.forEach((code, l) -> sections.add(lignes.progression(c, code, l, ctx)));
        RecapitulatifService.Calcul recap = recapitulatif.calculer(annee, toutes);
        ControleRapport.Contexte analyse = new ControleRapport.Contexte(annee, c, toutes, recap.valeurs(),
                recap.precedent(), ctx);
        return new Etat(c, toutes, sections, analyse, controles.bloquants(analyse));
    }

    public List<Passage> passages(int annee) {
        Etat e = etat(annee, null);
        return RegleCampagne.passages(e.campagne(), e.sections(), e.bloquants(), LocalDate.now(horloge));
    }

    // ─── Écriture ──────────────────────────────────────────────────────────

    public Campagne creer(int annee, Compte acteur) {
        if (campagnes.existsByAnnee(annee)) {
            throw new RegleRapportException("CAMPAGNE_EXISTANTE", "La campagne " + annee + " existe déjà.");
        }
        CampagneRapport c = new CampagneRapport();
        c.setAnnee(annee);
        c.setEtape(EtapeCampagne.PREPARATION);
        c.setArreteBudget(LocalDate.of(annee, 10, 31));
        c.setCreePar(acteur == null ? null : acteur.getEmail());
        for (String code : Rubriques.ORDRE) c.getRubriques().add(new RubriqueCampagne(code, null, null, false, null));
        c.getHistorique().add(new JalonCampagne(EtapeCampagne.PREPARATION, LocalDateTime.now(horloge),
                JournalRapport.nomAffiche(acteur), null, false, null));
        campagnes.save(c);
        journal.enregistrer("CREATION", annee, "campagne", acteur, null, false);
        return resume(c);
    }

    public CampagneDetail modifierParametres(int annee, Parametres p, Compte acteur) {
        CampagneRapport c = exiger(annee);
        if (c.getEtape() == EtapeCampagne.CLOTUREE) {
            throw new RegleRapportException(GardeCampagne.CODE, "Campagne clôturée : rouvrez-la pour modifier ses paramètres.");
        }
        verifierOrdre(p.ouverture(), "ouverture", p.finSaisie(), "fin de la saisie");
        verifierOrdre(p.finSaisie(), "fin de la saisie", p.finRevue(), "fin de la revue");
        verifierOrdre(p.finRevue(), "fin de la revue", p.cloturePrevue(), "clôture prévue");
        c.setOuverture(p.ouverture());
        c.setFinSaisie(p.finSaisie());
        c.setFinRevue(p.finRevue());
        c.setCloturePrevue(p.cloturePrevue());
        c.setArreteBudget(p.arreteBudget());
        if (p.relances() != null) {
            List<Integer> jours = p.relances().joursAvant() == null ? List.of() : p.relances().joursAvant();
            if (jours.stream().anyMatch(j -> j == null || j < 1 || j > 60)) {
                throw new IllegalArgumentException("Les relances se programment de 1 à 60 jours avant la fin de la saisie.");
            }
            c.setRelancesActives(p.relances().actives());
            c.setRelancesJoursAvant(String.join(",", jours.stream().distinct().sorted(Comparator.reverseOrder())
                    .map(String::valueOf).toList()));
        }
        if (p.rubriques() != null) {
            for (RubriqueAffectation a : p.rubriques()) {
                Rubriques.exiger(a.code());
                RubriqueCampagne r = rubrique(c, a.code());
                if (a.neant() && !r.isNeant()) verifierRubriqueVide(annee, a.code());
                boolean avecNom = a.responsable() != null && a.responsable().nom() != null && !a.responsable().nom().isBlank();
                r.setResponsableNom(avecNom ? a.responsable().nom().trim() : null);
                r.setResponsableSlug(avecNom ? a.responsable().slug() : null);
                r.setNeant(a.neant());
                if (!a.neant()) r.setMotifNeant(null);
            }
        }
        journal.enregistrer("PARAMETRES", annee, "campagne", acteur, null, false);
        return detail(c);
    }

    /** Marque (ou démarque) une rubrique « Néant » ; refusé si elle contient des lignes. */
    public void marquerNeant(int annee, String code, boolean neant, String motif, Compte acteur) {
        Rubriques.exiger(code);
        CampagneRapport c = exiger(annee);
        if (c.getEtape() == EtapeCampagne.CLOTUREE) {
            throw new RegleRapportException(GardeCampagne.CODE, "Campagne clôturée : rouvrez-la pour modifier ses rubriques.");
        }
        if (neant) verifierRubriqueVide(annee, code);
        RubriqueCampagne r = rubrique(c, code);
        r.setNeant(neant);
        r.setMotifNeant(neant && motif != null && !motif.isBlank() ? motif.trim() : null);
        journal.enregistrer(neant ? "NEANT" : "NEANT_RETIRE", annee, code, acteur, motif, false);
    }

    /**
     * Passage d'étape (PATCH …/status). La clôture verrouille les lignes validées de l'année ; la réouverture
     * (directeur, motif) les remet à l'état validé.
     */
    public CampagneDetail changerEtape(int annee, ChangementEtapeRequest r, Compte acteur) {
        Etat e = etat(annee, acteur);
        CampagneRapport c = e.campagne();
        List<Passage> passages = RegleCampagne.passages(c, e.sections(), e.bloquants(), LocalDate.now(horloge));
        RegleCampagne.Decision d = RegleCampagne.verifier(c, r.cible(), r.forcer(), r.motif(), acteur, passages);

        if (d.vers() == EtapeCampagne.CLOTUREE) {
            // Valeurs figées avant le verrouillage (mêmes lignes validées) : valeurs « N-1 » de la campagne suivante.
            recapitulatif.figer(c, e.analyse().valeurs());
            workflow.verrouillerAnnee(annee, acteur);
            c.setCloture(LocalDate.now(horloge));
        }
        if (d.reouverture()) {
            workflow.rouvrirAnnee(annee, acteur);
            c.setCloture(null);
        }
        c.setEtape(d.vers());
        String motif = r.motif() == null || r.motif().isBlank() ? null : r.motif().trim();
        c.getHistorique().add(new JalonCampagne(d.vers(), LocalDateTime.now(horloge), JournalRapport.nomAffiche(acteur),
                motif, d.force(), null));
        journal.enregistrer(d.reouverture() ? "REOUVERTURE" : "ETAPE_" + d.vers(), annee, "campagne", acteur, motif, d.force());
        return detail(c);
    }

    /**
     * Reprise des données permanentes de l'année précédente : enseignants-chercheurs actifs, doctorants et
     * mastériens toujours inscrits, cadres toujours en poste (rattachés à l'année, remis en brouillon pour la
     * validation de l'année) et responsables des rubriques. Jamais de données annuelles (thèses,
     * publications, ouvrages, budget, résumé…). Sans doublon : une fiche n'existe qu'une fois.
     */
    public Reprise reprendre(int annee, boolean apercu, Compte acteur) {
        CampagneRapport c = exiger(annee);
        if (c.getEtape() != EtapeCampagne.PREPARATION && c.getEtape() != EtapeCampagne.SAISIE) {
            throw new RegleRapportException(GardeCampagne.CODE,
                    "La reprise n'est possible qu'en préparation ou pendant la saisie.");
        }
        int source = annee - 1;
        // Première campagne : aucune campagne précédente. Les fiches encore actives créées avant cette année
        // (année de référence antérieure ou absente) sont alors reprises, sans responsables à recopier.
        CampagneRapport precedente = campagnes.findByAnnee(source).orElse(null);
        boolean premiere = precedente == null && campagnes.findAll().stream().noneMatch(x -> x.getAnnee() < annee);
        if (precedente == null && !premiere) {
            throw new ResourceNotFoundException("Aucune campagne " + source + " à reprendre.");
        }

        List<Chercheur> chercheurs = aReprendre(Chercheur.class, annee, premiere,
                x -> x.getStatut() == null || x.getStatut() == StatutChercheur.ACTIF);
        List<Doctorant> doctorants = aReprendre(Doctorant.class, annee, premiere, x -> x.getStatut() == StatutDoctorant.EN_COURS);
        List<Masterien> masteriens = aReprendre(Masterien.class, annee, premiere, x -> x.getStatut() == StatutMasterien.EN_COURS);
        List<CadreEquivalent> cadres = aReprendre(CadreEquivalent.class, annee, premiere, x -> x.getDateSortie() == null);
        List<RubriqueCampagne> responsables = precedente == null ? List.of() : precedente.getRubriques().stream()
                .filter(r -> r.getResponsableNom() != null)
                .filter(r -> c.rubrique(r.getCode()).map(x -> x.getResponsableNom() == null).orElse(true))
                .toList();

        List<ElementRepris> elements = List.of(
                new ElementRepris("Enseignants-chercheurs toujours actifs", chercheurs.size()),
                new ElementRepris("Doctorants toujours inscrits", doctorants.size()),
                new ElementRepris("Mastériens toujours inscrits", masteriens.size()),
                new ElementRepris("Cadres toujours en poste", cadres.size()),
                new ElementRepris("Identité de la structure (F1)", 1),
                new ElementRepris("Responsables des rubriques", responsables.size()));
        if (apercu) return new Reprise(source, elements, c.getRepriseLe());

        String motif = "Reprise des données permanentes de " + source;
        List<FormulaireBase> repris = new ArrayList<>();
        repris.addAll(chercheurs);
        repris.addAll(doctorants);
        repris.addAll(masteriens);
        repris.addAll(cadres);
        for (FormulaireBase f : repris) {
            f.setAnneeReference(annee);
            f.setStatutValidation(StatutValidation.BROUILLON);
            f.setValidePar(null);
            f.setValideLe(null);
            f.setMotifRejet(null);
            historique.ajouter(WorkflowService.categorieDe(f), f, EvenementLigne.Type.MODIFIE, acteur, motif);
        }
        for (RubriqueCampagne r : responsables) {
            RubriqueCampagne cible = rubrique(c, r.getCode());
            cible.setResponsableNom(r.getResponsableNom());
            cible.setResponsableSlug(r.getResponsableSlug());
        }
        c.setRepriseLe(LocalDateTime.now(horloge));
        journal.enregistrer("REPRISE", annee, "campagne " + source, acteur, null, false);
        return new Reprise(source, elements, c.getRepriseLe());
    }

    // ─── Interne ───────────────────────────────────────────────────────────

    public CampagneRapport exiger(int annee) {
        return campagnes.findByAnnee(annee)
                .orElseThrow(() -> new ResourceNotFoundException("Aucune campagne pour l'année " + annee + "."));
    }

    /** Fiches de l'année précédente ; pour la première campagne, toutes celles d'avant {@code annee} ou sans année. */
    private <T extends FormulaireBase> List<T> aReprendre(Class<T> cls, int annee, boolean premiere, Predicate<T> filtre) {
        if (!premiere) return parAnnee(cls, annee - 1, filtre);
        return em.createQuery("select f from " + cls.getSimpleName()
                        + " f where f.anneeReference is null or f.anneeReference < :a", cls)
                .setParameter("a", annee).getResultList().stream().filter(filtre).toList();
    }

    private <T extends FormulaireBase> List<T> parAnnee(Class<T> cls, int annee, Predicate<T> filtre) {
        return em.createQuery("select f from " + cls.getSimpleName() + " f where f.anneeReference = :a", cls)
                .setParameter("a", annee).getResultList().stream().filter(filtre).toList();
    }

    private void verifierRubriqueVide(int annee, String code) {
        int n = lignes.sources(annee, code).size();
        if (n > 0) {
            throw new RegleRapportException("NEANT_REFUSE", "La rubrique " + code + " contient "
                    + RegleCampagne.nombre(n, "ligne", "lignes") + " : elle ne peut pas être marquée « Néant ».");
        }
    }

    private static RubriqueCampagne rubrique(CampagneRapport c, String code) {
        return c.rubrique(code).orElseGet(() -> {
            RubriqueCampagne r = new RubriqueCampagne(code, null, null, false, null);
            c.getRubriques().add(r);
            return r;
        });
    }

    private static void verifierOrdre(LocalDate avant, String nomAvant, LocalDate apres, String nomApres) {
        if (avant != null && apres != null && apres.isBefore(avant)) {
            throw new IllegalArgumentException("La date de " + nomApres + " doit suivre celle de " + nomAvant + ".");
        }
    }

    static Campagne resume(CampagneRapport c) {
        return new Campagne(c.getAnnee(), c.getEtape(), c.getOuverture(), c.getFinSaisie(), c.getArreteBudget(),
                c.getFinRevue(), c.getCloturePrevue(), c.getCloture(), c.getEtape() == EtapeCampagne.CLOTUREE);
    }

    CampagneDetail detail(CampagneRapport c) {
        List<RubriqueAffectation> rubriques = Rubriques.ORDRE.stream().map(code -> {
            RubriqueCampagne r = c.rubrique(code).orElse(new RubriqueCampagne(code, null, null, false, null));
            return new RubriqueAffectation(code, r.getResponsableNom() == null ? null
                    : new Responsable(r.getResponsableNom(), r.getResponsableSlug()), r.isNeant());
        }).toList();
        List<Integer> jours = c.getRelancesJoursAvant() == null || c.getRelancesJoursAvant().isBlank() ? List.of()
                : Arrays.stream(c.getRelancesJoursAvant().split(",")).map(String::trim).map(Integer::valueOf).toList();
        Parametres p = new Parametres(c.getOuverture(), c.getFinSaisie(), c.getFinRevue(), c.getCloturePrevue(),
                c.getArreteBudget(), rubriques, new Relances(c.isRelancesActives(), jours));
        List<Jalon> historique = c.getHistorique().stream().map(j -> new Jalon(j.getEtape(), j.getDate(), j.getAuteur(),
                j.getMotif(), j.isForce(), j.getCompteRendu())).toList();
        // Réunions et envoi des relances : phases suivantes (e-mails).
        return new CampagneDetail(c.getAnnee(), c.getEtape(), c.getOuverture(), c.getFinSaisie(), c.getArreteBudget(),
                c.getFinRevue(), c.getCloturePrevue(), c.getCloture(), c.getEtape() == EtapeCampagne.CLOTUREE, p,
                historique, List.of(), false, versionFinale(c.getAnnee()));
    }
}
