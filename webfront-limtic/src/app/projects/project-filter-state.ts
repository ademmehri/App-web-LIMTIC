import { ParamMap, Params } from '@angular/router';

import { ProjectPeriod, ProjectQuery, ProjectSort, ProjectType } from '../models/project.model';
import { PROJECT_TYPES } from './project-utils';

/** Filtres de /projets, portés par l'URL (?statut=&type=&programme=&axe=&annee=&pays=&q=&tri=). */
export type ProjectFilters = Omit<ProjectQuery, 'page'>;

export const PERIODS: { value: ProjectPeriod; label: string }[] = [
  { value: 'tous', label: 'Tous' },
  { value: 'en-cours', label: 'En cours' },
  { value: 'a-venir', label: 'À venir' },
  { value: 'termines', label: 'Terminés' },
];

export const SORTS: { value: ProjectSort; label: string }[] = [
  { value: 'recents', label: 'Plus récents' },
  { value: 'fin', label: 'Date de fin' },
  { value: 'titre', label: 'Titre A→Z' },
];

export const DEFAULT_FILTERS: ProjectFilters = {
  statut: 'tous', type: '', programme: '', axe: '', annee: '', pays: '', q: '', tri: 'recents',
};
export const DEFAULT_QUERY: ProjectQuery = { ...DEFAULT_FILTERS, page: 1 };

/** Filtres qui comptent dans « Filtres (n) » et « Effacer les filtres ». */
export const FILTER_KEYS = ['type', 'programme', 'axe', 'annee', 'pays'] as const;

export function parseProjectFilters(p: ParamMap): ProjectFilters {
  const statut = p.get('statut');
  const tri = p.get('tri');
  const type = p.get('type') ?? '';
  const annee = p.get('annee') ?? '';
  return {
    statut: PERIODS.some(x => x.value === statut) ? (statut as ProjectPeriod) : 'tous',
    type: PROJECT_TYPES.includes(type as ProjectType) ? (type as ProjectType) : '',
    programme: (p.get('programme') ?? '').slice(0, 120),
    axe: p.get('axe') ?? '',
    annee: /^\d{4}$/.test(annee) ? annee : '',
    pays: (p.get('pays') ?? '').slice(0, 60),
    q: (p.get('q') ?? '').slice(0, 100),
    tri: SORTS.some(x => x.value === tri) ? (tri as ProjectSort) : 'recents',
  };
}

export function toProjectParams(f: ProjectFilters): Params {
  return {
    statut: f.statut === 'tous' ? null : f.statut,
    type: f.type || null,
    programme: f.programme || null,
    axe: f.axe || null,
    annee: f.annee || null,
    pays: f.pays || null,
    q: f.q.trim() || null,
    tri: f.tri === 'recents' ? null : f.tri,
  };
}

export function activeFilterCount(f: ProjectFilters): number {
  return FILTER_KEYS.filter(k => !!f[k]).length;
}
