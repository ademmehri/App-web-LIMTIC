package org.projetweb.projetweb.service.rapport;

import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Condition;
import org.projetweb.projetweb.dto.RapportDtos.CampagneDtos.Passage;
import org.projetweb.projetweb.dto.RapportDtos.LigneDtos.Progression;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.RubriqueCampagne;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Règles de passage entre les étapes d'une campagne, identiques à {@code transitionChecks} de
 * {@code webfront-limtic/src/app/report/campaign-rules.ts} (mêmes clés, libellés et détails) :
 * <ul>
 *   <li>PREPARATION → SAISIE (toutes) : dates fixées ; un responsable ou « Néant » par rubrique ; F1 saisie sans
 *       brouillon ni rejet ;</li>
 *   <li>SAISIE → REVUE (au moins une) : échéance de saisie atteinte ; ou toutes les rubriques soumises ou
 *       « Néant » ;</li>
 *   <li>REVUE → CLOTUREE (toutes) : aucun contrôle bloquant (impératif : jamais forcé) ; aucune ligne soumise ;
 *       F2 et F18 entièrement validés.</li>
 * </ul>
 * Passage forcé : directeur seulement, motif obligatoire, refusé si une condition impérative manque.
 * Réouverture CLOTUREE → REVUE : directeur seulement, motif obligatoire.
 * Classe sans état ni dépendance (testée directement).
 */
public final class RegleCampagne {

    private RegleCampagne() {}

    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.FRENCH);

    /** Passage accepté : réouverture ou non, forcé ou non. */
    public record Decision(EtapeCampagne de, EtapeCampagne vers, boolean reouverture, boolean force) {}

    public static List<Passage> passages(CampagneRapport c, List<Progression> sections, Long bloquants, LocalDate aujourdhui) {
        Map<String, Progression> parCode = sections.stream()
                .collect(Collectors.toMap(Progression::code, Function.identity(), (a, b) -> a));

        List<String> datesManquantes = new ArrayList<>();
        if (c.getOuverture() == null) datesManquantes.add("ouverture");
        if (c.getFinSaisie() == null) datesManquantes.add("fin de la saisie");
        if (c.getFinRevue() == null) datesManquantes.add("fin de la revue");
        if (c.getCloturePrevue() == null) datesManquantes.add("clôture prévue");

        List<String> sansResponsable = Rubriques.ORDRE.stream().filter(code -> {
            Optional<RubriqueCampagne> r = c.rubrique(code);
            return r.isEmpty() || (r.get().getResponsableNom() == null && !r.get().isNeant());
        }).toList();

        Progression f1 = parCode.get("F1");
        boolean f1Ok = f1 != null && f1.total() > 0 && f1.brouillons() + f1.rejetees() == 0;

        boolean echeanceOk = c.getFinSaisie() != null && !aujourdhui.isBefore(c.getFinSaisie());
        List<String> nonSoumises = sections.stream()
                .filter(s -> !s.neant() && (s.total() == 0 || s.brouillons() + s.rejetees() > 0))
                .map(Progression::code).toList();

        long enAttente = sections.stream().mapToLong(Progression::soumises).sum();
        Progression f2 = parCode.get("F2");
        Progression f18 = parCode.get("F18");

        List<Condition> prep = List.of(
                new Condition("dates", "Dates de la campagne fixées", datesManquantes.isEmpty(),
                        datesManquantes.isEmpty() ? null : "À renseigner : " + String.join(", ", datesManquantes), false),
                new Condition("responsables", "Un responsable (ou « Néant ») pour chaque rubrique", sansResponsable.isEmpty(),
                        sansResponsable.isEmpty() ? null : nombre(sansResponsable.size(), "rubrique sans responsable",
                                "rubriques sans responsable") + " : " + codes(sansResponsable), false),
                new Condition("f1", "Identité de la structure (F1) complétée", f1Ok,
                        f1Ok ? null : f1 == null || f1.total() == 0 ? "Fiche d’identité non saisie"
                                : "Fiche d’identité encore en brouillon", false));
        List<Condition> saisie = List.of(
                new Condition("echeance", "Échéance de saisie atteinte", echeanceOk,
                        c.getFinSaisie() != null ? "Fin de la saisie : " + jour(c.getFinSaisie()) : "Échéance non fixée", false),
                new Condition("rubriques", "Toutes les rubriques soumises ou marquées « Néant »", nonSoumises.isEmpty(),
                        nonSoumises.isEmpty() ? null : nombre(nonSoumises.size(), "rubrique incomplète",
                                "rubriques incomplètes") + " : " + codes(nonSoumises), false));
        List<Condition> revue = List.of(
                new Condition("controles", "Aucun contrôle bloquant", bloquants != null && bloquants == 0,
                        bloquants == null ? "Contrôles non vérifiés" : bloquants > 0
                                ? nombre(bloquants, "contrôle bloquant à corriger", "contrôles bloquants à corriger") : null,
                        true),
                new Condition("soumis", "Aucune ligne « Soumis » en attente", enAttente == 0,
                        enAttente > 0 ? nombre(enAttente, "ligne à valider ou rejeter", "lignes à valider ou rejeter") : null,
                        false),
                new Condition("f2", "Résumé (F2) validé par le directeur", validee(f2),
                        validee(f2) ? null : "Toutes les parties du résumé doivent être validées", false),
                new Condition("f18", "Budget (F18) validé par le directeur", validee(f18),
                        validee(f18) ? null : c.getArreteBudget() != null ? "Budget arrêté au " + jour(c.getArreteBudget())
                                : "Budget non validé", false));

        return List.of(
                new Passage(EtapeCampagne.PREPARATION, EtapeCampagne.SAISIE, "toutes", prep, toutes(prep), true),
                new Passage(EtapeCampagne.SAISIE, EtapeCampagne.REVUE, "une", saisie,
                        saisie.stream().anyMatch(Condition::ok), true),
                new Passage(EtapeCampagne.REVUE, EtapeCampagne.CLOTUREE, "toutes", revue, toutes(revue),
                        revue.stream().allMatch(x -> x.ok() || !x.imperative())));
    }

    /**
     * Vérifie le passage demandé. Refus : 409 ({@link RegleRapportException}) pour un passage impossible ou des
     * conditions non remplies, 403 pour un forçage ou une réouverture par un autre rôle que le directeur,
     * 400 pour un motif manquant.
     */
    public static Decision verifier(CampagneRapport c, EtapeCampagne cible, boolean force, String motif,
                                    Compte acteur, List<Passage> passages) {
        if (cible == null) throw new IllegalArgumentException("L'étape demandée (« statut » ou « etape ») est obligatoire.");
        EtapeCampagne de = c.getEtape();
        boolean directeur = acteur != null && acteur.getRole() == Role.ROLE_DIRECTEUR;
        boolean avecMotif = motif != null && !motif.isBlank();

        if (de == EtapeCampagne.CLOTUREE && cible == EtapeCampagne.REVUE) {
            if (!directeur) throw new AccessDeniedException("Seul le directeur peut rouvrir une campagne clôturée.");
            if (!avecMotif) throw new IllegalArgumentException("Le motif de la réouverture est obligatoire.");
            return new Decision(de, cible, true, false);
        }
        if (cible != de.suivante()) {
            throw new RegleRapportException("PASSAGE_IMPOSSIBLE", "Passage impossible de " + de + " à " + cible
                    + (de.suivante() == null ? " : la campagne est clôturée (réouverture vers REVUE seulement)."
                    : " : l'étape suivante est " + de.suivante() + "."));
        }
        Passage p = passages.stream().filter(x -> x.from() == de && x.to() == cible).findFirst().orElseThrow();
        List<Condition> manquantes = p.conditions().stream().filter(x -> !x.ok()).toList();
        if (p.pret()) return new Decision(de, cible, false, false);
        if (!force) {
            throw new RegleRapportException("CONDITIONS_NON_REMPLIES",
                    "Conditions de passage non remplies : " + manquantes.stream().map(Condition::label)
                            .collect(Collectors.joining(" ; ")) + ".", manquantes);
        }
        if (!directeur) throw new AccessDeniedException("Seul le directeur peut forcer un passage d'étape.");
        if (!avecMotif) throw new IllegalArgumentException("Le motif est obligatoire pour forcer un passage.");
        if (!p.forcable()) {
            List<Condition> imperatives = manquantes.stream().filter(Condition::imperative).toList();
            throw new RegleRapportException("CONDITION_IMPERATIVE", "Passage impossible, même forcé : "
                    + imperatives.stream().map(x -> x.label() + (x.detail() == null ? "" : " (" + x.detail() + ")"))
                    .collect(Collectors.joining(" ; ")) + ".", imperatives);
        }
        return new Decision(de, cible, false, true);
    }

    /** Rubrique non vide et complète (toutes ses lignes validées), ou « Néant ». */
    public static boolean terminee(Progression s) {
        return s.neant() || (s.total() > 0 && s.validees() == s.total());
    }

    private static boolean validee(Progression s) {
        return s != null && s.total() > 0 && terminee(s);
    }

    private static boolean toutes(List<Condition> l) {
        return l.stream().allMatch(Condition::ok);
    }

    static String nombre(long n, String un, String plusieurs) {
        return n + " " + (n > 1 ? plusieurs : un);
    }

    static String codes(List<String> l) {
        return l.size() > 4 ? String.join(", ", l.subList(0, 4)) + "…" : String.join(", ", l);
    }

    static String jour(LocalDate d) {
        return JOUR.format(d);
    }
}
