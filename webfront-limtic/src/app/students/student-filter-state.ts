import { ParamMap, Params } from '@angular/router';
import { Student, StudentType, ValidationStatus, isAdminStudent, isDoctorant } from '../models/student.model';
import { collator, normalize } from '../researchers/researcher-labels';
import { WORDING, personName, supervisorsOf } from './student-labels';

export type StatusFilter = 'en-cours' | 'termines' | 'tous';
export type SortKey = 'nom' | 'directeur' | 'axe' | 'inscription' | 'soutenance';
export type StudentView = 'grille' | 'liste';
/** Année de thèse ; « 4 » vaut « 4e année et plus ». */
export type LevelFilter = '' | '1' | '2' | '3' | '4';

export interface StudentSort {
  key: SortKey;
  desc: boolean;
}

/**
 * État de l'annuaire, entièrement porté par l'URL :
 * ?type=&q=&niveau=&promotion=&directeur|encadrant=&axe=&statut=&soutenance=&validation=&tri=&vue=
 */
export interface StudentFilterState {
  type: StudentType;
  q: string;
  niveau: LevelFilter;
  promotion: string;
  encadrant: string;
  axe: string;
  statut: StatusFilter;
  /** Année civile de soutenance (accès depuis les indicateurs). */
  soutenance: number | null;
  validation: ValidationStatus | '';
  tri: StudentSort;
  vue: StudentView;
}

export const DEFAULT_SORT: StudentSort = { key: 'nom', desc: false };

export const DEFAULT_FILTERS: StudentFilterState = {
  type: 'doctorants', q: '', niveau: '', promotion: '', encadrant: '', axe: '', statut: 'en-cours',
  soutenance: null, validation: '', tri: DEFAULT_SORT, vue: 'grille',
};

/** Choix du menu « Tri » ; les en-têtes du tableau permettent les autres combinaisons. */
export const SORT_CHOICES: StudentSort[] = [
  { key: 'nom', desc: false },
  { key: 'nom', desc: true },
  { key: 'inscription', desc: true },
  { key: 'inscription', desc: false },
  { key: 'soutenance', desc: true },
];

const SORT_KEYS: SortKey[] = ['nom', 'directeur', 'axe', 'inscription', 'soutenance'];
const VALIDATIONS: ValidationStatus[] = ['BROUILLON', 'SOUMIS', 'VALIDE'];

export function sortLabel(s: StudentSort, type: StudentType): string {
  switch (s.key) {
    case 'nom': return s.desc ? 'Nom Z→A' : 'Nom A→Z';
    case 'directeur': return `${WORDING[type].supervisor} ${s.desc ? 'Z→A' : 'A→Z'}`;
    case 'axe': return `Axe ${s.desc ? 'Z→A' : 'A→Z'}`;
    case 'inscription': return s.desc ? 'Inscription récente' : 'Inscription ancienne';
    case 'soutenance': return s.desc ? 'Soutenance récente' : 'Soutenance ancienne';
  }
}

export function sortToParam(s: StudentSort): string {
  return (s.desc ? '-' : '') + s.key;
}

export function statusOptions(type: StudentType): { value: StatusFilter; label: string }[] {
  return [
    { value: 'en-cours', label: 'En cours' },
    { value: 'termines', label: WORDING[type].doneMany },
    { value: 'tous', label: 'Tous' },
  ];
}

export function parseFilters(p: ParamMap): StudentFilterState {
  const type: StudentType = p.get('type') === 'masteriens' ? 'masteriens' : 'doctorants';
  const statut = p.get('statut');
  const niveau = p.get('niveau') ?? '';
  const soutenance = Number(p.get('soutenance'));
  const validation = p.get('validation') ?? '';
  const tri = p.get('tri') ?? '';
  const triKey = tri.replace(/^-/, '') as SortKey;
  return {
    type,
    q: (p.get('q') ?? '').slice(0, 100),
    niveau: type === 'doctorants' && ['1', '2', '3', '4'].includes(niveau) ? (niveau as LevelFilter) : '',
    promotion: type === 'masteriens' && /^\d{4}-\d{4}$/.test(p.get('promotion') ?? '') ? p.get('promotion')! : '',
    encadrant: p.get(WORDING[type].supervisorParam) ?? '',
    axe: p.get('axe') ?? '',
    statut: statut === 'termines' || statut === 'tous' ? statut : 'en-cours',
    soutenance: Number.isInteger(soutenance) && soutenance > 1990 ? soutenance : null,
    validation: VALIDATIONS.includes(validation as ValidationStatus) ? (validation as ValidationStatus) : '',
    tri: SORT_KEYS.includes(triKey) ? { key: triKey, desc: tri.startsWith('-') } : DEFAULT_SORT,
    vue: p.get('vue') === 'liste' ? 'liste' : 'grille',
  };
}

/** Paramètres d'URL : les valeurs par défaut sont omises pour des liens courts. */
export function toQueryParams(f: StudentFilterState): Params {
  const other = f.type === 'doctorants' ? 'encadrant' : 'directeur';
  return {
    type: f.type === 'doctorants' ? null : f.type,
    q: f.q.trim() || null,
    niveau: f.niveau || null,
    promotion: f.promotion || null,
    [WORDING[f.type].supervisorParam]: f.encadrant || null,
    [other]: null,
    axe: f.axe || null,
    statut: f.statut === 'en-cours' ? null : f.statut,
    soutenance: f.soutenance,
    validation: f.validation || null,
    tri: f.tri.key === 'nom' && !f.tri.desc ? null : sortToParam(f.tri),
    vue: f.vue === 'grille' ? null : f.vue,
  };
}

/** Nombre de filtres actifs hors recherche (badge du bouton « Filtres » sur mobile). */
export function panelFilterCount(f: StudentFilterState): number {
  return [f.niveau, f.promotion, f.encadrant, f.axe, f.validation, f.soutenance, f.statut !== 'en-cours']
    .filter(Boolean).length;
}

type Criterion = 'niveau' | 'promotion' | 'encadrant' | 'axe' | 'statut' | 'validation';

function matchesText(s: Student, q: string): boolean {
  if (!q) return true;
  const haystack = normalize([
    personName(s), s.sujet, s.axe?.nom ?? '', ...supervisorsOf(s).map(personName), ...s.coEncadrants.map(personName),
  ].join(' '));
  return normalize(q).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}

/**
 * Applique tous les filtres, sauf `ignore` : sert à compter les fiches par
 * option d'un menu en tenant compte des autres filtres.
 */
export function filterStudents<T extends Student>(list: T[], f: StudentFilterState, ignore?: Criterion): T[] {
  const q = f.q.trim();
  return list.filter(s =>
    (ignore === 'statut' || f.statut === 'tous' || (f.statut === 'en-cours') === (s.statut === 'EN_COURS'))
    && (ignore === 'niveau' || !f.niveau || (isDoctorant(s)
      && (f.niveau === '4' ? s.anneeThese >= 4 : s.anneeThese === Number(f.niveau))))
    && (ignore === 'promotion' || !f.promotion || (!isDoctorant(s) && s.promotion === f.promotion))
    && (ignore === 'encadrant' || !f.encadrant || supervisorsOf(s).some(p => p.slug === f.encadrant))
    && (ignore === 'axe' || !f.axe || s.axe?.slug === f.axe)
    && (ignore === 'validation' || !f.validation || (isAdminStudent(s) && s.validation === f.validation))
    && (!f.soutenance || s.dateSoutenance?.startsWith(String(f.soutenance)))
    && matchesText(s, q));
}

export function sortStudents<T extends Student>(list: T[], sort: StudentSort): T[] {
  const byName = (a: T, b: T) => collator.compare(a.nom, b.nom) || collator.compare(a.prenom, b.prenom);
  const supervisor = (s: T) => supervisorsOf(s)[0]?.nom ?? '';
  const dir = sort.desc ? -1 : 1;
  const compare: Record<SortKey, (a: T, b: T) => number> = {
    nom: (a, b) => dir * byName(a, b),
    directeur: (a, b) => dir * collator.compare(supervisor(a), supervisor(b)) || byName(a, b),
    axe: (a, b) => dir * collator.compare(a.axe?.nom ?? '', b.axe?.nom ?? '') || byName(a, b),
    inscription: (a, b) => dir * a.dateInscription.localeCompare(b.dateInscription) || byName(a, b),
    // fiches sans soutenance toujours en fin de liste
    soutenance: (a, b) => {
      if (!a.dateSoutenance || !b.dateSoutenance) return (a.dateSoutenance ? -1 : 0) + (b.dateSoutenance ? 1 : 0) || byName(a, b);
      return dir * a.dateSoutenance.localeCompare(b.dateSoutenance) || byName(a, b);
    },
  };
  return [...list].sort(compare[sort.key]);
}
