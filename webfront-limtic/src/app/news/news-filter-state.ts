import { ParamMap, Params } from '@angular/router';
import { NewsQuery } from '../models/news.model';

export const DEFAULT_NEWS_QUERY: NewsQuery = { categorie: '', axe: '', annee: '', q: '', page: 1 };

/** Filtres de /actualites, portés par l'URL (?categorie=&axe=&annee=&q=&page=). */
export function parseNewsQuery(p: ParamMap): NewsQuery {
  const annee = p.get('annee') ?? '';
  const page = Number(p.get('page'));
  return {
    categorie: (p.get('categorie') ?? '').slice(0, 60),
    axe: (p.get('axe') ?? '').slice(0, 80),
    annee: /^\d{4}$/.test(annee) ? annee : '',
    q: (p.get('q') ?? '').slice(0, 100),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function toNewsParams(q: NewsQuery): Params {
  return {
    categorie: q.categorie || null,
    axe: q.axe || null,
    annee: q.annee || null,
    q: q.q.trim() || null,
    page: q.page > 1 ? q.page : null,
  };
}
