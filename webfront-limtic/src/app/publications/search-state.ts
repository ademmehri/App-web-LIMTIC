import { ParamMap, Params } from '@angular/router';
import { PubSort, SORTS } from './publication-sort';

export type SearchMode = 'mots' | 'sens';
/** `pertinence` (défaut) devient « récentes d'abord » sans requête. */
export type SearchSort = PubSort;
export type SearchLang = '' | 'fr' | 'en';
export type SearchRanking = '' | 'q1q2' | 'core';
/** `CONFERENCE` regroupe les conférences internationales et nationales. */
export type SearchTypeFilter =
  | '' | 'REVUE' | 'CONFERENCE' | 'CONFERENCE_INTERNATIONALE' | 'CONFERENCE_NATIONALE' | 'CHAPITRE' | 'OUVRAGE'
  | 'RAPPORT_TECHNIQUE' | 'THESE';

/**
 * État complet d'une recherche, porté par l'URL :
 * /publications?q=&mode=&type=&annee=&axe=&langue=&classement=&tri=&page=
 * `annee` : « 2025- » (depuis 2025) ou « 2020-2023 » (période).
 */
export interface SearchState {
  q: string;
  mode: SearchMode;
  type: SearchTypeFilter;
  annee: string;
  axe: string;
  langue: SearchLang;
  classement: SearchRanking;
  tri: SearchSort;
  page: number;
  /** Liste complète demandée sans requête ni filtre (« Voir toutes les publications »). */
  tout: boolean;
}

export const DEFAULT_SEARCH: SearchState = {
  q: '', mode: 'mots', type: '', annee: '', axe: '', langue: '', classement: '', tri: 'pertinence', page: 1, tout: false,
};

export const TYPE_OPTIONS: { value: SearchTypeFilter; label: string }[] = [
  { value: '', label: 'Tous les types' },
  { value: 'REVUE', label: 'Articles de revue' },
  { value: 'CONFERENCE_INTERNATIONALE', label: 'Conférences internationales' },
  { value: 'CONFERENCE_NATIONALE', label: 'Conférences nationales' },
  { value: 'CHAPITRE', label: 'Chapitres' },
  { value: 'OUVRAGE', label: 'Ouvrages' },
  { value: 'RAPPORT_TECHNIQUE', label: 'Rapports techniques' },
  { value: 'THESE', label: 'Thèses et mémoires' },
];

export const LANG_OPTIONS: { value: SearchLang; label: string }[] = [
  { value: '', label: 'Toutes les langues' },
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'Anglais' },
];

export const MODE_OPTIONS: { value: SearchMode; label: string }[] = [
  { value: 'mots', label: 'Mots-clés' },
  { value: 'sens', label: 'Sens (sémantique)' },
];

const YEAR_RE = /^(\d{4})?-(\d{4})?$|^\d{4}$/;
const pick = <T extends string>(v: string | null, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly string[]).includes(v ?? '') ? ((v ?? '') as T) : fallback;

export function parseSearch(p: ParamMap): SearchState {
  const annee = p.get('annee') ?? '';
  const page = Number(p.get('page'));
  return {
    q: (p.get('q') ?? '').slice(0, 200),
    mode: pick(p.get('mode'), ['mots', 'sens'] as const, 'mots'),
    type: pick(p.get('type'), ['', 'REVUE', 'CONFERENCE', 'CONFERENCE_INTERNATIONALE',
      'CONFERENCE_NATIONALE', 'CHAPITRE', 'OUVRAGE', 'RAPPORT_TECHNIQUE', 'THESE'] as const, ''),
    annee: YEAR_RE.test(annee) ? annee : '',
    axe: (p.get('axe') ?? '').slice(0, 60),
    langue: pick(p.get('langue'), ['', 'fr', 'en'] as const, ''),
    classement: pick(p.get('classement'), ['', 'q1q2', 'core'] as const, ''),
    // « tri=date » : anciens liens, équivalent à « récentes d'abord »
    tri: p.get('tri') === 'date' ? 'recent' : pick(p.get('tri'), SORTS, 'pertinence'),
    page: Number.isInteger(page) && page > 1 ? page : 1,
    tout: p.get('tout') === '1',
  };
}

/** Valeurs par défaut omises : liens courts et partageables. */
export function toSearchParams(s: SearchState): Params {
  return {
    q: s.q.trim() || null,
    mode: s.mode === 'mots' ? null : s.mode,
    type: s.type || null,
    annee: s.annee || null,
    axe: s.axe || null,
    langue: s.langue || null,
    classement: s.classement || null,
    tri: s.tri === 'pertinence' ? null : s.tri,
    page: s.page > 1 ? s.page : null,
    tout: s.tout && !hasCriteria(s) ? '1' : null,
  };
}

/** Une requête ou au moins un filtre : on affiche la page de résultats. */
export function hasSearch(s: SearchState): boolean {
  return s.tout || hasCriteria(s);
}

function hasCriteria(s: SearchState): boolean {
  return !!(s.q.trim() || s.type || s.annee || s.axe || s.langue || s.classement);
}

/** Filtres actifs hors requête et tri (badge « Filtres (n) »). */
export function activeFilters(s: SearchState): number {
  return [s.type, s.annee, s.axe, s.langue, s.classement].filter(Boolean).length;
}

export function yearRange(annee: string): { from: number | null; to: number | null } {
  if (!annee) return { from: null, to: null };
  if (/^\d{4}$/.test(annee)) return { from: +annee, to: +annee };
  const [a, b] = annee.split('-');
  return { from: a ? +a : null, to: b ? +b : null };
}
