import {
  GradeCode, PublicationRanking, PublicationType, ResearcherStatus, ResearcherSummary,
} from '../models/researcher.model';

export interface GradeInfo {
  code: GradeCode;
  label: string;
  corps: 'A' | 'B';
  /** Ordre hiérarchique pour le tri par grade. */
  rang: number;
}

export const GRADES: readonly GradeInfo[] = [
  { code: 'PR', label: 'Professeur',             corps: 'A', rang: 1 },
  { code: 'MC', label: 'Maître de conférences',  corps: 'A', rang: 2 },
  { code: 'MT', label: 'Maître technologue',     corps: 'A', rang: 3 },
  { code: 'MA', label: 'Maître-assistant',       corps: 'B', rang: 4 },
  { code: 'TE', label: 'Technologue',            corps: 'B', rang: 5 },
  { code: 'AS', label: 'Assistant',              corps: 'B', rang: 6 },
];

const GRADE_BY_CODE = new Map(GRADES.map(g => [g.code, g]));

export function gradeLabel(code: GradeCode): string {
  return GRADE_BY_CODE.get(code)?.label ?? code;
}

export function gradeRank(code: GradeCode): number {
  return GRADE_BY_CODE.get(code)?.rang ?? 99;
}

export const STATUS_LABELS: Record<ResearcherStatus, string> = {
  ACTIF: 'Actif',
  EMERITE: 'Professeur émérite',
  RETRAITE: 'Retraité',
};

/** « Pr. » pour le corps A universitaire, « Dr. » pour les maîtres-assistants. */
export function honorific(grade: GradeCode): string {
  if (grade === 'PR' || grade === 'MC') return 'Pr.';
  if (grade === 'MA') return 'Dr.';
  return '';
}

export function fullName(r: Pick<ResearcherSummary, 'prenom' | 'nom'>): string {
  return `${r.prenom} ${r.nom}`.trim();
}

export function initials(prenom: string, nom: string): string {
  return `${prenom.trim().charAt(0)}${nom.trim().charAt(0)}`.toUpperCase();
}

/** Comparaison alphabétique française (accents et casse ignorés). */
export const collator = new Intl.Collator('fr', { sensitivity: 'base' });

/** Normalise pour la recherche plein texte (minuscules, sans accents). */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export const PUBLICATION_TYPES: readonly { code: PublicationType; label: string }[] = [
  { code: 'REVUE',                    label: 'Article de revue' },
  { code: 'CONFERENCE_INTERNATIONALE', label: 'Conférence internationale' },
  { code: 'CONFERENCE_NATIONALE',     label: 'Conférence nationale' },
  { code: 'CHAPITRE',                 label: 'Chapitre d’ouvrage' },
  { code: 'OUVRAGE',                  label: 'Ouvrage' },
  { code: 'RAPPORT',                  label: 'Rapport' },
];

export function publicationTypeLabel(code: PublicationType): string {
  return PUBLICATION_TYPES.find(t => t.code === code)?.label ?? code;
}

const RANKING_HELP: Record<string, string> = {
  Q1: 'Q1 : revue classée dans le premier quart de sa discipline (source : Scimago Journal Rank).',
  Q2: 'Q2 : revue classée dans le deuxième quart de sa discipline (source : Scimago Journal Rank).',
  Q3: 'Q3 : revue classée dans le troisième quart de sa discipline (source : Scimago Journal Rank).',
  Q4: 'Q4 : revue classée dans le dernier quart de sa discipline (source : Scimago Journal Rank).',
  'A*': 'CORE A* : conférence de tout premier plan dans sa discipline (source : classement CORE des conférences).',
  A: 'CORE A : conférence d’excellent niveau dans sa discipline (source : classement CORE des conférences).',
  B: 'CORE B : conférence de bon niveau dans sa discipline (source : classement CORE des conférences).',
  C: 'CORE C : conférence répondant aux critères minimaux (source : classement CORE des conférences).',
};

export function rankingHelp(r: PublicationRanking): string {
  return RANKING_HELP[r.niveau] ?? '';
}

/** Classe CSS du badge : q1…q4, core-astar, core-a, core-b, core-c. */
export function rankingTone(r: PublicationRanking): string {
  if (r.systeme === 'SJR') return r.niveau.toLowerCase();
  return 'core-' + (r.niveau === 'A*' ? 'astar' : r.niveau.toLowerCase());
}

/** Année d'une date ISO ou d'une année seule. */
export function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 12 mars 2024 », « mars 2024 » ou « 2024 » selon la précision disponible. */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!m) return String(y);
  const month = MONTHS[m - 1];
  return d ? `${d} ${month} ${y}` : `${month} ${y}`;
}

export function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}
