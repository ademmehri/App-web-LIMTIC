import { CheckLevel, SectionCode } from '../models/report.model';
import { SECTION_ORDER, SUMMARY_LINES } from './report-sections.config';

/**
 * Contrôles du rapport d'activité, appliqués rubrique par rubrique avant la génération. Utilisés par
 * l'écran « Contrôles », le tableau de bord (compteurs), l'aperçu (contrôles de la page affichée) et la
 * génération (une version finale exige zéro contrôle bloquant). Le serveur applique les mêmes règles
 * (docs/backend-todo.md, Y-20) ; `report-checks.ts` les évalue sur les données de développement.
 *
 * Un contrôle `BLOQUANT` empêche la version finale et ne peut jamais être ignoré ; un `AVERTISSEMENT`
 * peut être ignoré par un administrateur, avec un motif journalisé.
 */
export type CheckCode =
  | 'CHAMP_OBLIGATOIRE' | 'CIN' | 'PUBLICATION_AUTEUR' | 'RESUME_LONGUEUR' | 'PAGE_DE_GARDE' | 'RUBRIQUE_VIDE'
  | 'LIGNES_SOUMISES' | 'THESE_ENCADRANT'
  | 'DOUBLON' | 'BUDGET_DEPASSE' | 'BILAN_CHIFFRES' | 'DOCTORAT_DUREE' | 'DATES_THESE' | 'VARIATION';

/**
 * Où mène « Corriger » :
 * - `lignes` : la rubrique filtrée sur les lignes concernées (ou le panneau de la ligne s'il n'y en a qu'une) ;
 * - `rubrique` : la rubrique (formulaires F1, F2, F18, rubrique vide) ;
 * - `validation` : la file de validation filtrée sur la rubrique ;
 * - `recapitulatif` : la ligne du récapitulatif (comparaison avec l'année précédente).
 */
export type CheckTarget = 'lignes' | 'rubrique' | 'validation' | 'recapitulatif' | 'parametres';

export interface CheckRule {
  code: CheckCode;
  niveau: CheckLevel;
  sections: SectionCode[];
  titre: string;
  /** Problème constaté pour `n` éléments de la rubrique. */
  message: (n: number, section: SectionCode) => string;
  /** Comment corriger, en une phrase. */
  correction: string;
  /** Règle, telle qu'appliquée par le serveur. */
  regle: string;
  cible: CheckTarget;
}

const s = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const FORMS: SectionCode[] = ['F1', 'F2', 'F18'];
const TABLES: SectionCode[] = SECTION_ORDER.filter(c => !FORMS.includes(c));
const SUMMARY_SECTIONS = [...new Set(SUMMARY_LINES.map(l => l.section))];

/** Seuils des avertissements. */
export const CHECK_LIMITS = {
  resume: 500,
  doctoratAnnees: 6,
  /** Variation signalée à partir de 50 % et d'au moins 3 unités. */
  variationPct: 50,
  variationMin: 3,
};

export const CHECK_RULES: CheckRule[] = [
  // ── Bloquants ──────────────────────────────────────────────────────
  {
    code: 'PAGE_DE_GARDE', niveau: 'BLOQUANT', sections: ['F1'], titre: 'Page de garde incomplète',
    message: n => `${s(n, 'information manque', 'informations manquent')} sur la page de garde`,
    correction: 'Complétez l’identité du laboratoire dans les paramètres généraux et désignez le directeur.',
    regle: 'Dénomination, code, établissement, université et chef de la structure renseignés.', cible: 'parametres',
  },
  {
    code: 'CHAMP_OBLIGATOIRE', niveau: 'BLOQUANT', sections: SECTION_ORDER.filter(c => c !== 'F1'), titre: 'Champ obligatoire manquant',
    message: (n, section) => (FORMS.includes(section)
      ? `${s(n, 'champ obligatoire est vide', 'champs obligatoires sont vides')}`
      : `${s(n, 'ligne a', 'lignes ont')} un champ obligatoire vide`),
    correction: 'Ouvrez chaque ligne et complétez les champs signalés.',
    regle: 'Toutes les colonnes obligatoires de la rubrique sont renseignées (règles de complétude de la rubrique).', cible: 'lignes',
  },
  {
    code: 'CIN', niveau: 'BLOQUANT', sections: ['F4', 'F5', 'F6'], titre: 'CIN invalide ou en double',
    message: n => `${s(n, 'CIN est invalide ou en double', 'CIN sont invalides ou en double')}`,
    correction: 'Saisissez le numéro de la carte d’identité nationale : 8 chiffres, propre à chaque personne.',
    regle: 'CIN composé de 8 chiffres, différent pour chaque personne de la rubrique.', cible: 'lignes',
  },
  {
    code: 'PUBLICATION_AUTEUR', niveau: 'BLOQUANT', sections: ['F7', 'F8', 'F9'], titre: 'Publication sans auteur du laboratoire',
    message: n => `${s(n, 'publication n’a', 'publications n’ont')} aucun auteur membre du laboratoire`,
    correction: 'Ajoutez l’auteur membre du laboratoire, tel qu’il est écrit sur sa fiche, ou retirez la publication.',
    regle: 'Au moins un auteur figure parmi les membres de l’année (enseignants-chercheurs, doctorants, cadres, mastériens).', cible: 'lignes',
  },
  {
    code: 'THESE_ENCADRANT', niveau: 'BLOQUANT', sections: ['F13'], titre: 'Thèse soutenue sans encadrant',
    message: n => `${s(n, 'thèse soutenue n’a', 'thèses soutenues n’ont')} pas de directeur de thèse`,
    correction: 'Renseignez le directeur de thèse sur la fiche du doctorant.',
    regle: 'Chaque thèse soutenue a au moins un directeur.', cible: 'lignes',
  },
  {
    code: 'RESUME_LONGUEUR', niveau: 'BLOQUANT', sections: ['F2'], titre: 'Résumé trop long',
    message: n => `${s(n, 'paragraphe dépasse', 'paragraphes dépassent')} ${CHECK_LIMITS.resume} caractères`,
    correction: `Raccourcissez chaque paragraphe à ${CHECK_LIMITS.resume} caractères au plus.`,
    regle: `Historique, thématiques et bilan : ${CHECK_LIMITS.resume} caractères au plus chacun.`, cible: 'rubrique',
  },
  {
    code: 'RUBRIQUE_VIDE', niveau: 'BLOQUANT', sections: TABLES, titre: 'Rubrique ni complète ni « Néant »',
    message: () => 'La rubrique est vide et n’est pas marquée « Néant »',
    correction: 'Ajoutez les éléments de l’année ou marquez la rubrique « Néant cette année ».',
    regle: 'Une rubrique sans ligne doit être marquée « Néant » pour figurer au rapport.', cible: 'rubrique',
  },
  {
    code: 'LIGNES_SOUMISES', niveau: 'BLOQUANT', sections: SECTION_ORDER, titre: 'Lignes soumises non validées',
    message: n => `${s(n, 'ligne attend', 'lignes attendent')} encore une validation`,
    correction: 'Validez ou rejetez ces lignes dans la file de validation.',
    regle: 'Aucune ligne à l’état « Soumis » : seules les lignes validées figurent au rapport.', cible: 'validation',
  },

  // ── Avertissements ─────────────────────────────────────────────────
  {
    code: 'DOUBLON', niveau: 'AVERTISSEMENT', sections: ['F7', 'F8', 'F9'], titre: 'Doublon probable',
    message: n => `${s(n, 'ligne semble', 'lignes semblent')} saisie${n > 1 ? 's' : ''} deux fois`,
    correction: 'Comparez les lignes et supprimez le doublon, ou ignorez l’avertissement s’il s’agit de deux publications distinctes.',
    regle: 'Même DOI, ou même titre une fois les accents, la casse et la ponctuation retirés.', cible: 'lignes',
  },
  {
    code: 'BUDGET_DEPASSE', niveau: 'AVERTISSEMENT', sections: ['F18'], titre: 'Crédits engagés supérieurs aux crédits alloués',
    message: n => `${s(n, 'rubrique budgétaire a', 'rubriques budgétaires ont')} plus de crédits engagés qu’alloués`,
    correction: 'Vérifiez les montants saisis dans le budget.',
    regle: 'Pour chaque rubrique budgétaire : crédits engagés ≤ crédits alloués.', cible: 'rubrique',
  },
  {
    code: 'BILAN_CHIFFRES', niveau: 'AVERTISSEMENT', sections: ['F2'], titre: 'Bilan différent du récapitulatif',
    message: n => `Le bilan cite ${s(n, 'chiffre différent', 'chiffres différents')} du récapitulatif`,
    correction: 'Mettez le bilan à jour avec les valeurs du récapitulatif, ou corrigez les données sources.',
    regle: 'Chaque nombre suivi d’un indicateur (« 12 publications », « 3 thèses ») est égal à la valeur calculée.', cible: 'rubrique',
  },
  {
    code: 'DOCTORAT_DUREE', niveau: 'AVERTISSEMENT', sections: ['F4'], titre: `Doctorat de plus de ${CHECK_LIMITS.doctoratAnnees} ans`,
    message: n => `${s(n, 'doctorant est inscrit', 'doctorants sont inscrits')} depuis plus de ${CHECK_LIMITS.doctoratAnnees} ans`,
    correction: 'Vérifiez la date d’inscription et le statut (soutenu, abandon).',
    regle: `Plus de ${CHECK_LIMITS.doctoratAnnees} ans entre la première inscription et le 31/12 de l’année du rapport.`, cible: 'lignes',
  },
  {
    code: 'DATES_THESE', niveau: 'AVERTISSEMENT', sections: ['F13'], titre: 'Soutenance antérieure à l’inscription',
    message: n => `${s(n, 'thèse a', 'thèses ont')} une date de soutenance antérieure à l’inscription`,
    correction: 'Corrigez la date d’inscription ou de soutenance sur la fiche du doctorant.',
    regle: 'Date de soutenance postérieure à la date de première inscription.', cible: 'lignes',
  },
  {
    code: 'VARIATION', niveau: 'AVERTISSEMENT', sections: SUMMARY_SECTIONS, titre: 'Forte variation par rapport à l’année précédente',
    message: n => `${s(n, 'indicateur varie', 'indicateurs varient')} fortement : à vérifier`,
    correction: 'Vérifiez que toutes les lignes de l’année sont saisies et validées ; une variation peut être normale.',
    regle: `Écart d’au moins ${CHECK_LIMITS.variationPct} % et ${CHECK_LIMITS.variationMin} unités avec la valeur du rapport précédent.`, cible: 'recapitulatif',
  },
];

export const CHECK_RULE = new Map(CHECK_RULES.map(r => [r.code, r]));
