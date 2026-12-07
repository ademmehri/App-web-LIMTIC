import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, switchMap } from 'rxjs';

import { environment } from '../../environments/environment';
import { PublicationResponse } from '../models/publication.model';
import { PublicationService } from './publication-service';
import {
  SearchState, SearchTypeFilter, yearRange,
} from '../publications/search-state';
import { detectLanguage, excerpt, normalizeText, queryTerms } from '../publications/text-utils';
import { PubSort, compareText, effectiveSort, typeRank } from '../publications/publication-sort';
import { splitName } from '../publications/author-match';

/** Un résultat : la publication, son score éventuel et son extrait. */
export interface SearchHit {
  pub: PublicationResponse;
  /** Score de pertinence 0–1 (recherche sémantique ou /api/search). */
  score: number | null;
  extrait: string;
  /** Page de l'extrait dans le PDF, si l'API la fournit. */
  page: number | null;
  langue: 'fr' | 'en' | null;
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
}

export interface SearchFacets {
  types: FacetValue[];
  axes: FacetValue[];
  langues: FacetValue[];
  classements: FacetValue[];
}

export interface SearchResult {
  hits: SearchHit[];
  facets: SearchFacets;
  durationMs: number;
}

/** Format attendu de GET /api/search (non encore exposé par le back). */
interface ApiSearchResponse {
  total: number;
  dureeMs: number;
  resultats: { publication: PublicationResponse; score: number; extrait: string; page: number | null }[];
  facettes: Record<'types' | 'axes' | 'langues' | 'classements', { valeur: string; libelle: string; total: number }[]>;
}

export interface Suggestion {
  kind: 'publication' | 'auteur' | 'motcle';
  label: string;
  /** Publication (id), auteur (slug) ou mot-clé. */
  value: string;
}

const CACHE_MS = 5 * 60 * 1000;

/**
 * Moteur de recherche des publications.
 * - si `environment.searchApi` : GET /api/search et /api/search/suggest ;
 * - sinon, endpoints existants : /api/publications, /recherche?motCle=,
 *   /recherche/annee, /api/ia/recherche (sémantique), puis filtres, facettes
 *   et tri calculés côté client.
 */
@Injectable({ providedIn: 'root' })
export class PublicationSearchService {
  private readonly http = inject(HttpClient);
  private readonly pubs = inject(PublicationService);
  private readonly api = environment.apiUrl;

  private cache$: Observable<PublicationResponse[]> | null = null;
  private cachedAt = 0;

  /** Toutes les publications publiées (mises en cache 5 minutes). */
  all(): Observable<PublicationResponse[]> {
    if (!this.cache$ || Date.now() - this.cachedAt > CACHE_MS) {
      this.cachedAt = Date.now();
      this.cache$ = this.pubs.listerPubliees().pipe(
        catchError(err => {
          this.cache$ = null;
          throw err;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.cache$;
  }

  latest(count: number): Observable<PublicationResponse[]> {
    return this.all().pipe(map(list => [...list].sort(byDate).slice(0, count)));
  }

  search(state: SearchState): Observable<SearchResult> {
    const started = performance.now();
    if (environment.searchApi) return this.searchApi(state);
    return this.baseHits(state).pipe(
      map(base => {
        const filtered = applyFilters(base, state);
        const hits = sortHits(filtered, state);
        return {
          hits,
          facets: buildFacets(base, state),
          durationMs: performance.now() - started,
        };
      }),
    );
  }

  /** Suggestions pendant la frappe : publications, auteurs (côté appelant) et mots-clés. */
  suggest(q: string): Observable<Suggestion[]> {
    if (environment.searchApi) {
      return this.http.get<Suggestion[]>(`${this.api}/search/suggest`, { params: { q } })
        .pipe(catchError(() => of([])));
    }
    const terms = queryTerms(q);
    if (!terms.length) return of([]);
    return this.all().pipe(
      map(list => {
        const has = (text: string) => terms.every(t => normalizeText(text).includes(t));
        const titles = list.filter(p => has(p.titre)).slice(0, 4)
          .map(p => ({ kind: 'publication' as const, label: p.titre, value: String(p.id) }));
        const keywords = [...new Set(list.flatMap(p => p.motsCles ?? []))]
          .filter(k => has(k)).slice(0, 3)
          .map(k => ({ kind: 'motcle' as const, label: k, value: k }));
        return [...titles, ...keywords];
      }),
      catchError(() => of([])),
    );
  }

  // ── Endpoints existants ────────────────────────────────────────────
  private baseHits(state: SearchState): Observable<SearchHit[]> {
    const q = state.q.trim();
    const terms = queryTerms(q);

    if (q && state.mode === 'sens') {
      return this.http.get<{ resultats: { id: number; score: number; extrait: string }[] }>(
        `${this.api}/ia/recherche`, { params: { q } },
      ).pipe(
        switchMap(res => this.all().pipe(map(list => {
          const byId = new Map(list.map(p => [p.id, p]));
          const seen = new Set<number>();
          const hits: SearchHit[] = [];
          for (const r of res.resultats ?? []) {
            const pub = byId.get(r.id);
            if (!pub || seen.has(r.id)) continue;
            seen.add(r.id);
            hits.push(toHit(pub, terms, r.score, r.extrait));
          }
          // Les publications qui contiennent tous les mots de la requête suivent, même écartées par le sens
          // (score négatif : elles restent après les résultats sémantiques, classées entre elles par les mots).
          for (const pub of list) {
            const s = textScore(pub, terms);
            if (s > 0 && !seen.has(pub.id)) hits.push(toHit(pub, terms, -1 + s / 1000, null));
          }
          return hits;
        }))),
      );
    }

    if (q) {
      // Recherche par mot-clé existante (serveur), complétée par une recherche
      // plein texte sur le titre, le résumé, les mots-clés et l'auteur.
      const server$ = this.pubs.rechercherParMotCle(q).pipe(catchError(() => of([] as PublicationResponse[])));
      return server$.pipe(
        switchMap(serverHits => this.all().pipe(map(list => {
          const serverIds = new Set(serverHits.map(p => p.id));
          return list
            .map(p => ({ p, s: textScore(p, terms) + (serverIds.has(p.id) ? 3 : 0) }))
            .filter(x => x.s > 0)
            .map(x => toHit(x.p, terms, x.s, null));
        }))),
      );
    }

    const { from, to } = yearRange(state.annee);
    if (from && from === to) {
      return this.pubs.rechercherParAnnee(from).pipe(map(list => list.map(p => toHit(p, [], null, null))));
    }
    return this.all().pipe(map(list => list.map(p => toHit(p, [], null, null))));
  }

  // ── Futur endpoint unifié ──────────────────────────────────────────
  private searchApi(state: SearchState): Observable<SearchResult> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries({ ...state, page: String(state.page) })) {
      if (v) params = params.set(k, String(v));
    }
    return this.http.get<ApiSearchResponse>(`${this.api}/search`, { params }).pipe(
      map(res => {
        const facet = (key: keyof ApiSearchResponse['facettes']) =>
          (res.facettes?.[key] ?? []).map(f => ({ value: f.valeur, label: f.libelle, count: f.total }));
        return {
          hits: res.resultats.map(r => ({
            pub: r.publication, score: r.score, extrait: r.extrait, page: r.page,
            langue: r.publication.langue ?? null,
          })),
          facets: { types: facet('types'), axes: facet('axes'), langues: facet('langues'), classements: facet('classements') },
          durationMs: res.dureeMs,
        };
      }),
    );
  }
}

// ── Fonctions pures ──────────────────────────────────────────────────
function byDate(a: PublicationResponse, b: PublicationResponse): number {
  return (b.anneePublication - a.anneePublication) || (b.dateCreation ?? '').localeCompare(a.dateCreation ?? '');
}

function toHit(pub: PublicationResponse, terms: string[], score: number | null, extrait: string | null): SearchHit {
  let text = extrait?.trim() ?? '';
  const title = (pub.titre ?? '').trim();
  if (title && text.toLowerCase().startsWith(title.toLowerCase())) text = text.slice(title.length).trim();
  return {
    pub,
    score,
    extrait: excerpt(text.length > 40 ? text : pub.resume ?? '', terms),
    page: null,
    langue: pub.langue ?? detectLanguage(`${pub.titre} ${pub.resume ?? ''}`),
  };
}

function textScore(p: PublicationResponse, terms: string[]): number {
  if (!terms.length) return 0;
  const title = normalizeText(p.titre ?? '');
  const keywords = normalizeText((p.motsCles ?? []).join(' '));
  const author = normalizeText(p.auteurNomComplet ?? '');
  const abstract = normalizeText(p.resume ?? '');
  let score = 0;
  for (const t of terms) {
    const s = (title.includes(t) ? 3 : 0) + (keywords.includes(t) ? 2 : 0)
      + (author.includes(t) ? 2 : 0) + (abstract.includes(t) ? 1 : 0);
    if (!s) return 0;
    score += s;
  }
  return score;
}

function matchesType(p: PublicationResponse, type: SearchTypeFilter): boolean {
  if (!type) return true;
  if (type === 'CONFERENCE') return p.type === 'CONFERENCE_INTERNATIONALE' || p.type === 'CONFERENCE_NATIONALE';
  return p.type === type;
}

function matchesRanking(p: PublicationResponse, r: SearchState['classement']): boolean {
  if (!r) return true;
  const c = p.classement;
  if (!c) return false;
  return r === 'q1q2' ? c.systeme === 'SJR' && ['Q1', 'Q2'].includes(c.niveau)
    : c.systeme === 'CORE' && ['A*', 'A'].includes(c.niveau);
}

type FilterKey = 'type' | 'annee' | 'axe' | 'langue' | 'classement';

function applyFilters(hits: SearchHit[], s: SearchState, except?: FilterKey): SearchHit[] {
  const { from, to } = yearRange(s.annee);
  const axes = s.axe ? s.axe.split(',') : [];
  return hits.filter(({ pub: p, langue }) =>
    (except === 'type' || matchesType(p, s.type))
    && (except === 'annee' || ((!from || p.anneePublication >= from) && (!to || p.anneePublication <= to)))
    && (except === 'axe' || !axes.length || (p.axes ?? []).some(a => axes.includes(String(a.id))))
    && (except === 'langue' || !s.langue || langue === s.langue)
    && (except === 'classement' || matchesRanking(p, s.classement)));
}

function sortHits(hits: SearchHit[], s: SearchState): SearchHit[] {
  const list = [...hits];
  const sort = effectiveSort(s.tri, !!s.q.trim(), hits.some(h => h.pub.axes?.length));
  const firstAxis = (p: PublicationResponse) => p.axes?.[0]?.nom ?? null;
  const compare: Record<PubSort, (a: SearchHit, b: SearchHit) => number> = {
    pertinence: (a, b) => ((b.score ?? 0) - (a.score ?? 0)) || byDate(a.pub, b.pub),
    recent: (a, b) => byDate(a.pub, b.pub),
    ancien: (a, b) => byDate(b.pub, a.pub),
    type: (a, b) => typeRank(a.pub.type) - typeRank(b.pub.type) || byDate(a.pub, b.pub),
    auteur: (a, b) => compareText(splitName(a.pub.auteurNomComplet).nom, splitName(b.pub.auteurNomComplet).nom) || byDate(a.pub, b.pub),
    axe: (a, b) => compareText(firstAxis(a.pub), firstAxis(b.pub)) || byDate(a.pub, b.pub),
  };
  return list.sort(compare[sort]);
}

export const TYPE_LABELS: Record<string, string> = {
  REVUE: 'Articles de revue',
  CONFERENCE_INTERNATIONALE: 'Conférences internationales',
  CONFERENCE_NATIONALE: 'Conférences nationales',
  CHAPITRE: 'Chapitres',
  OUVRAGE: 'Ouvrages',
  RAPPORT_TECHNIQUE: 'Rapports techniques',
  THESE: 'Thèses et mémoires',
};

/** Effectifs de chaque valeur, calculés en ignorant le filtre du groupe concerné. */
function buildFacets(base: SearchHit[], s: SearchState): SearchFacets {
  const count = (key: FilterKey, values: (h: SearchHit) => { value: string; label: string }[]) => {
    const counts = new Map<string, FacetValue>();
    for (const h of applyFilters(base, s, key)) {
      for (const v of values(h)) {
        const cur = counts.get(v.value) ?? { ...v, count: 0 };
        cur.count++;
        counts.set(v.value, cur);
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  };
  return {
    types: count('type', h => (h.pub.type ? [{ value: h.pub.type, label: TYPE_LABELS[h.pub.type] ?? h.pub.type }] : [])),
    axes: count('axe', h => (h.pub.axes ?? []).map(a => ({ value: String(a.id), label: a.nom }))),
    langues: count('langue', h => (h.langue ? [{ value: h.langue, label: h.langue === 'fr' ? 'Français' : 'Anglais' }] : [])),
    classements: count('classement', h => {
      const c = h.pub.classement;
      if (c?.systeme === 'SJR' && ['Q1', 'Q2'].includes(c.niveau)) return [{ value: 'q1q2', label: 'Q1–Q2' }];
      if (c?.systeme === 'CORE' && ['A*', 'A'].includes(c.niveau)) return [{ value: 'core', label: 'CORE A*/A' }];
      return [];
    }),
  };
}
