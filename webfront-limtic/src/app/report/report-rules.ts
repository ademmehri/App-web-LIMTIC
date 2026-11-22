import { SummaryKey } from '../models/report.model';
import { GradeCode, ResearcherStatus } from '../models/researcher.model';

/**
 * Règles de calcul du récapitulatif chiffré. Utilisées pour l'aperçu provisoire (navigateur) et
 * par les données de développement ; le calcul de référence est fait par le serveur avec les mêmes
 * règles (docs/backend-todo.md, Y-17). Une source absente donne `null` (« — »), jamais 0.
 */
export interface RuleSources {
  chercheurs: { grade: GradeCode; statut: ResearcherStatus }[] | null;
  doctorants: { dateInscription: string; dateSoutenance: string | null }[] | null;
  masteriens: { dateInscription: string; dateSoutenance: string | null }[] | null;
  cadres: { statut: 'ACTIF' | 'ARCHIVE'; dateRecrutement: string }[] | null;
  /** `type` et `indexee` absents : la nature des publications n'est pas connue. */
  publications: { annee: number; type: string | null; indexee: boolean | null }[] | null;
  evenements: { debut: string; type: string; organiseParLabo: boolean }[] | null;
  conventions: { dateSignature: string; dateFin: string | null }[] | null;
  projets: { dateDebut: string; dateFin: string | null }[] | null;
  /** Rubriques propres au rapport (F8, F10, F11, F12) : lignes validées, avec l'année ou la date saisie. */
  ouvrages: { annee: string | null }[] | null;
  brevets: { date: string | null }[] | null;
  obtentions: { date: string | null }[] | null;
  habilitations: { date: string | null }[] | null;
}

export interface SummaryRule {
  key: SummaryKey;
  label: string;
  /** Rubrique d'où vient le chiffre. */
  section: string;
  regle: string;
}

export const CORPS_A: GradeCode[] = ['PR', 'MC', 'MT'];
export const CORPS_B: GradeCode[] = ['MA', 'TE', 'AS'];
const ORGANISED = ['SEMINAIRE', 'JOURNEE', 'CONFERENCE', 'ATELIER'];

export const SUMMARY_RULES: SummaryRule[] = [
  { key: 'corpsA', label: 'Corps A', section: 'F3', regle: 'Enseignants-chercheurs actifs au 31/12 dont le grade est Professeur, Maître de conférences ou Maître technologue.' },
  { key: 'corpsB', label: 'Corps B', section: 'F3', regle: 'Enseignants-chercheurs actifs au 31/12 dont le grade est Maître-assistant, Technologue ou Assistant.' },
  { key: 'doctorants', label: 'Doctorants', section: 'F4', regle: 'Doctorants inscrits au plus tard le 31/12 et non soutenus avant le 1er janvier de l’année.' },
  { key: 'cadres', label: 'Cadres', section: 'F5', regle: 'Cadres équivalents assistant actifs, recrutés au plus tard le 31/12.' },
  { key: 'masteriens', label: 'Étudiants en mastère', section: 'F6', regle: 'Mastériens inscrits au plus tard le 31/12 et non diplômés avant le 1er janvier de l’année.' },
  { key: 'publications', label: 'Publications impactées', section: 'F7', regle: 'Articles de revue de l’année, validés, publiés dans une revue indexée (classement renseigné).' },
  { key: 'ouvrages', label: 'Ouvrages', section: 'F8', regle: 'Ouvrages validés dont l’année d’édition est l’année du rapport.' },
  { key: 'chapitres', label: 'Chapitres d’ouvrage', section: 'F9', regle: 'Chapitres d’ouvrage de l’année, validés.' },
  { key: 'brevets', label: 'Brevets', section: 'F10', regle: 'Brevets validés dont la date (dépôt, publication ou délivrance) est dans l’année.' },
  { key: 'obtentions', label: 'Obtentions végétales', section: 'F11', regle: 'Certificats d’obtention végétale validés, enregistrés dans l’année.' },
  { key: 'habilitations', label: 'Habilitations', section: 'F12', regle: 'Habilitations universitaires et agrégations validées, obtenues dans l’année.' },
  { key: 'theses', label: 'Thèses soutenues', section: 'F13', regle: 'Doctorants dont la date de soutenance est dans l’année.' },
  { key: 'masteres', label: 'Mastères soutenus', section: 'F14', regle: 'Mastériens dont la date de soutenance est dans l’année.' },
  { key: 'seminaires', label: 'Séminaires et journées', section: 'F15', regle: 'Séminaires, journées, conférences et ateliers organisés par le laboratoire et débutant dans l’année (soutenances exclues).' },
  { key: 'conventions', label: 'Conventions', section: 'F16', regle: 'Conventions signées au plus tard le 31/12 et en vigueur pendant l’année.' },
  { key: 'projets', label: 'Projets', section: 'F17', regle: 'Projets en cours pendant l’année : début au plus tard le 31/12, fin non renseignée ou à partir du 1er janvier.' },
];

const inYear = (iso: string | null | undefined, year: number) => !!iso && iso.slice(0, 4) === String(year);
const startedBy = (iso: string | null | undefined, year: number) => !!iso && iso.slice(0, 10) <= `${year}-12-31`;
const notEndedBefore = (iso: string | null | undefined, year: number) => !iso || iso.slice(0, 10) >= `${year}-01-01`;

function count<T>(list: T[] | null, test: (x: T) => boolean): number | null {
  return list ? list.filter(test).length : null;
}

export function computeSummary(year: number, s: RuleSources): Record<SummaryKey, number | null> {
  // Une liste vide compte 0 ; une liste dont aucune publication n'a de type rend la nature inconnue (« — »).
  const typedPubs = s.publications && (s.publications.length === 0 || s.publications.some(p => p.type !== null)) ? s.publications : null;
  return {
    corpsA: count(s.chercheurs, c => c.statut === 'ACTIF' && CORPS_A.includes(c.grade)),
    corpsB: count(s.chercheurs, c => c.statut === 'ACTIF' && CORPS_B.includes(c.grade)),
    doctorants: count(s.doctorants, d => startedBy(d.dateInscription, year) && notEndedBefore(d.dateSoutenance, year)),
    cadres: count(s.cadres, c => c.statut === 'ACTIF' && startedBy(c.dateRecrutement, year)),
    masteriens: count(s.masteriens, m => startedBy(m.dateInscription, year) && notEndedBefore(m.dateSoutenance, year)),
    publications: count(typedPubs, p => p.annee === year && p.type === 'REVUE' && p.indexee === true),
    ouvrages: count(s.ouvrages, o => o.annee === String(year)),
    chapitres: count(typedPubs, p => p.annee === year && p.type === 'CHAPITRE'),
    brevets: count(s.brevets, b => inYear(b.date, year)),
    obtentions: count(s.obtentions, o => inYear(o.date, year)),
    habilitations: count(s.habilitations, h => inYear(h.date, year)),
    theses: count(s.doctorants, d => inYear(d.dateSoutenance, year)),
    masteres: count(s.masteriens, m => inYear(m.dateSoutenance, year)),
    seminaires: count(s.evenements, e => e.organiseParLabo && ORGANISED.includes(e.type) && inYear(e.debut, year)),
    conventions: count(s.conventions, c => startedBy(c.dateSignature, year) && notEndedBefore(c.dateFin, year)),
    projets: count(s.projets, p => startedBy(p.dateDebut, year) && notEndedBefore(p.dateFin, year)),
  };
}

export const EMPTY_SOURCES: RuleSources = {
  chercheurs: null, doctorants: null, masteriens: null, cadres: null, publications: null, evenements: null, conventions: null, projets: null,
  ouvrages: null, brevets: null, obtentions: null, habilitations: null,
};
