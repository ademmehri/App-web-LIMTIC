import { collator } from '../researchers/researcher-labels';

/** Tris des listes de publications (page de résultats et onglet du profil). */
export type PubSort = 'pertinence' | 'recent' | 'ancien' | 'type' | 'auteur' | 'axe';

export const SORT_LABELS: Record<PubSort, string> = {
  pertinence: 'Pertinence',
  recent: 'Année (récentes d’abord)',
  ancien: 'Année (anciennes d’abord)',
  type: 'Type',
  auteur: 'Premier auteur (A→Z)',
  axe: 'Axe (A→Z)',
};

export const SORTS = Object.keys(SORT_LABELS) as PubSort[];

/** « Pertinence » n'a de sens qu'avec une requête ; « Axe » qu'avec des publications rattachées à un axe. */
export function availableSorts(hasQuery: boolean, hasAxes: boolean): PubSort[] {
  return SORTS.filter(s => (s !== 'pertinence' || hasQuery) && (s !== 'axe' || hasAxes));
}

/** Tri réellement appliqué : repli sur « récentes d'abord » si le tri demandé n'est pas disponible. */
export function effectiveSort(sort: PubSort, hasQuery: boolean, hasAxes: boolean): PubSort {
  return availableSorts(hasQuery, hasAxes).includes(sort) ? sort : 'recent';
}

/** Ordre des types dans les groupes (du plus au moins évalué par les pairs). */
const TYPE_ORDER = ['REVUE', 'CONFERENCE_INTERNATIONALE', 'CONFERENCE_NATIONALE', 'OUVRAGE', 'CHAPITRE', 'RAPPORT_TECHNIQUE', 'RAPPORT', 'THESE'];

export function typeRank(type: string | null | undefined): number {
  const i = type ? TYPE_ORDER.indexOf(type) : -1;
  return i < 0 ? TYPE_ORDER.length : i;
}

/** Comparaison alphabétique ; les valeurs absentes passent en fin de liste. */
export function compareText(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return (a ? -1 : 0) + (b ? 1 : 0);
  return collator.compare(a, b);
}

/** Tris qui affichent des intertitres de groupe. */
export function groupedBy(sort: PubSort): 'annee' | 'type' | 'axe' | null {
  if (sort === 'recent' || sort === 'ancien') return 'annee';
  return sort === 'type' || sort === 'axe' ? sort : null;
}

export interface Group<T> {
  key: string;
  label: string;
  items: T[];
}

/** Regroupe des éléments déjà triés en blocs consécutifs de même clé. */
export function groupConsecutive<T>(items: T[], keyOf: (item: T) => { key: string; label: string }): Group<T>[] {
  const groups: Group<T>[] = [];
  for (const item of items) {
    const { key, label } = keyOf(item);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, label, items: [item] });
  }
  return groups;
}

export const NO_TYPE = 'Type non renseigné';
export const NO_AXIS = 'Sans axe de rattachement';
