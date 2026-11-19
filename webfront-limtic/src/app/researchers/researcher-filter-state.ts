import { ParamMap, Params } from '@angular/router';
import { GradeCode, ResearcherSummary } from '../models/researcher.model';
import { GRADES, collator, fullName, gradeRank, normalize } from './researcher-labels';

export type StatusFilter = 'actifs' | 'tous' | 'anciens';
export type SortKey = 'nom' | 'grade' | 'publications';

/** État des filtres, entièrement porté par l'URL (?q=&axes=&grades=&statut=&tri=). */
export interface ResearcherFilterState {
  q: string;
  axes: string[];
  grades: GradeCode[];
  statut: StatusFilter;
  tri: SortKey;
}

export const DEFAULT_FILTERS: ResearcherFilterState = {
  q: '', axes: [], grades: [], statut: 'actifs', tri: 'nom',
};

export const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'actifs',  label: 'Actifs' },
  { value: 'tous',    label: 'Tous' },
  { value: 'anciens', label: 'Émérites et retraités' },
];

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'nom',          label: 'Nom (A→Z)' },
  { value: 'grade',        label: 'Grade' },
  { value: 'publications', label: 'Nombre de publications' },
];

const GRADE_CODES = new Set<string>(GRADES.map(g => g.code));
const list = (v: string | null) => (v ? v.split(',').map(s => s.trim()).filter(Boolean) : []);

export function parseFilters(p: ParamMap): ResearcherFilterState {
  const statut = p.get('statut');
  const tri = p.get('tri');
  return {
    q: (p.get('q') ?? '').slice(0, 100),
    axes: list(p.get('axes')),
    grades: list(p.get('grades')).filter(g => GRADE_CODES.has(g)) as GradeCode[],
    statut: STATUS_OPTIONS.some(o => o.value === statut) ? (statut as StatusFilter) : 'actifs',
    tri: SORT_OPTIONS.some(o => o.value === tri) ? (tri as SortKey) : 'nom',
  };
}

/** Paramètres d'URL : les valeurs par défaut sont omises pour des liens courts. */
export function toQueryParams(f: ResearcherFilterState): Params {
  return {
    q: f.q.trim() || null,
    axes: f.axes.length ? f.axes.join(',') : null,
    grades: f.grades.length ? f.grades.join(',') : null,
    statut: f.statut === 'actifs' ? null : f.statut,
    tri: f.tri === 'nom' ? null : f.tri,
  };
}

/** Nombre de filtres actifs (le tri n'en est pas un). */
export function activeFilterCount(f: ResearcherFilterState): number {
  return f.axes.length + f.grades.length + (f.statut !== 'actifs' ? 1 : 0) + (f.q.trim() ? 1 : 0);
}

function matchesText(r: ResearcherSummary, q: string): boolean {
  if (!q) return true;
  const haystack = normalize([fullName(r), r.etablissement, ...r.axes.map(a => a.nom)].join(' '));
  return normalize(q).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}

function matchesStatus(r: ResearcherSummary, s: StatusFilter): boolean {
  if (s === 'tous') return true;
  return s === 'actifs' ? r.statut === 'ACTIF' : r.statut !== 'ACTIF';
}

/** Tous les filtres sauf les axes : sert à compter les chercheurs par axe. */
export function filterWithoutAxes(list: ResearcherSummary[], f: ResearcherFilterState): ResearcherSummary[] {
  return list.filter(r =>
    matchesStatus(r, f.statut)
    && (!f.grades.length || f.grades.includes(r.grade))
    && matchesText(r, f.q.trim()));
}

export function applyFilters(list: ResearcherSummary[], f: ResearcherFilterState): ResearcherSummary[] {
  const result = filterWithoutAxes(list, f)
    .filter(r => !f.axes.length || r.axes.some(a => f.axes.includes(a.slug)));
  const byName = (a: ResearcherSummary, b: ResearcherSummary) =>
    collator.compare(a.nom, b.nom) || collator.compare(a.prenom, b.prenom);
  const sorters: Record<SortKey, (a: ResearcherSummary, b: ResearcherSummary) => number> = {
    nom: byName,
    grade: (a, b) => gradeRank(a.grade) - gradeRank(b.grade) || byName(a, b),
    publications: (a, b) => (b.nbPublications ?? -1) - (a.nbPublications ?? -1) || byName(a, b),
  };
  return result.sort(sorters[f.tri]);
}
