import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, catchError, delay, finalize, from, map, of, shareReplay, switchMap } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  NewsCategory, NewsDraft, NewsItem, NewsLinkOption, NewsLinkType, NewsPage, NewsQuery, NewsStatus, NewsSummary,
} from '../models/news.model';
import { ModeratorService } from './moderator';
import { ResearcherService } from './researcher.service';
import { ProjectService } from './project.service';
import { EventService } from './event.service';
import { PublicationService } from './publication-service';
import {
  LEGACY_CATEGORIES, draftOf, fromLegacy, homeSelection, queryNews, relatedOf, summaryOf, toLegacyDto,
} from '../news/news-utils';
import { sanitizeArticle } from '../news/news-rich-text';
import { ResponseStatus } from './api/api-helpers';

type MockModule = typeof import('../mocks/news.mock');

export type NewsDecision = 'PUBLIEE' | 'REJETEE';

/**
 * Actualités du laboratoire.
 * - `environment.useMocks` : données fictives de `src/app/mocks/news.mock.ts` ;
 * - `environment.newsApi` : endpoints cibles (/api/actualites, /api/admin/actualites) ;
 * - sinon : /api/moderateur/news (titre, contenu, type, publication, auteur, date), filtré côté navigateur.
 */
@Injectable({ providedIn: 'root' })
export class NewsService {
  private readonly http = inject(HttpClient);
  /** Statut HTTP 404 de la réponse SSR pour une actualité introuvable. */
  private readonly status = inject(ResponseStatus);
  private readonly moderator = inject(ModeratorService);
  private readonly researchers = inject(ResearcherService);
  private readonly projects = inject(ProjectService);
  private readonly events = inject(EventService);
  private readonly publications = inject(PublicationService);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/actualites`;
  private readonly adminApi = `${environment.apiUrl}/admin/actualites`;

  /** Données fictives : `useMocks`, sauf si les actualités passent par le vrai back (`moderatorNewsApi`). */
  private readonly mocks = environment.useMocks && !environment.moderatorNewsApi;

  /** Le back accepte-t-il les champs enrichis (slug, chapeau, statut, liens…) ? L'image est acceptée partout. */
  readonly richFields = this.mocks || environment.newsApi;

  private legacy$: Observable<NewsItem[]> | null = null;

  /** GET /api/actualites/categories — liste administrable (ancien modèle : les deux types). */
  categories(): Observable<NewsCategory[]> {
    return this.fromMock(m => m.mockNewsCategories())
      ?? (environment.newsApi ? this.http.get<NewsCategory[]>(`${this.api}/categories`) : of(LEGACY_CATEGORIES));
  }

  /** GET /api/actualites?categorie=&axe=&annee=&q=&page= */
  list(q: NewsQuery): Observable<NewsPage> {
    const mock = this.fromMock(m => m.mockNewsList(q));
    if (mock) return mock;
    if (!environment.newsApi) return this.legacy().pipe(map(list => queryNews(list.map(summaryOf), q, LEGACY_CATEGORIES)));
    const params: Record<string, string> = { page: String(q.page) };
    for (const k of ['categorie', 'axe', 'annee'] as const) if (q[k]) params[k] = q[k];
    if (q.q.trim()) params['q'] = q.q.trim();
    return this.http.get<NewsPage>(this.api, { params });
  }

  /** GET /api/actualites/{slug} (ancien modèle : retrouvée par l'identifiant en fin de slug). */
  get(slug: string): Observable<NewsItem> {
    const mock = this.fromMock(m => m.mockNewsItem(slug));
    if (mock) return mock;
    if (!environment.newsApi) {
      return this.legacy(true).pipe(map(list => {
        const id = slug.split('-').pop();
        const n = list.find(x => x.statut === 'PUBLIEE' && (x.slug === slug || String(x.id) === id));
        if (!n) {
          this.status.notFound();
          throw new Error('404');
        }
        return n;
      }));
    }
    return this.http.get<NewsItem>(`${this.api}/${encodeURIComponent(slug)}`).pipe(
      this.status.markNotFound(),
      map(n => ({ ...n, contenu: sanitizeArticle(n.contenu) })),
    );
  }

  /** GET /api/actualites/a-la-une — l'actualité à la une (sinon la plus récente) puis les trois suivantes. */
  home(): Observable<NewsSummary[]> {
    return this.fromMock(m => m.mockNewsHome())
      ?? (environment.newsApi
        ? this.http.get<NewsSummary[]>(`${this.api}/a-la-une`)
        : this.legacy().pipe(map(list => homeSelection(list.map(summaryOf)))));
  }

  /** GET /api/actualites/{slug}/liees — même catégorie ou même axe (3 au plus). */
  related(slug: string): Observable<NewsSummary[]> {
    return this.fromMock(m => m.mockNewsRelated(slug))
      ?? (environment.newsApi
        ? this.http.get<NewsSummary[]>(`${this.api}/${encodeURIComponent(slug)}/liees`)
        : this.legacy().pipe(map(list => relatedOf(list.map(summaryOf), slug))));
  }

  // ── Administration ─────────────────────────────────────────────────
  /** GET /api/admin/actualites — toutes les actualités (un chercheur ne reçoit que les siennes). */
  adminList(): Observable<NewsItem[]> {
    return this.fromMock(m => m.mockNewsAdminList())
      ?? (environment.newsApi ? this.http.get<NewsItem[]>(this.adminApi) : this.legacy(true));
  }

  /**
   * POST (création) ou PUT /api/admin/actualites/{id} — multipart : `donnees` (JSON NewsDraft) et `image`
   * (fichier facultatif). Ancien modèle : POST / PUT /api/moderateur/news (titre, contenu, type, publication).
   */
  save(draft: NewsDraft, image: File | null): Observable<NewsItem> {
    const clean = { ...draft, contenu: sanitizeArticle(draft.contenu) };
    if (this.mocks) {
      const url = image && typeof URL !== 'undefined' ? URL.createObjectURL(image) : null;
      return this.fromMock(m => m.mockNewsSave(clean, url))!;
    }
    this.legacy$ = null;
    if (!environment.newsApi) {
      const dto = toLegacyDto(clean);
      const req$ = clean.id ? this.moderator.updateNews(clean.id, dto) : this.moderator.createNews(dto);
      // Nouvelle image : envoyée une fois l'actualité enregistrée (il faut son identifiant).
      return req$.pipe(
        switchMap(saved => (image ? this.moderator.uploadNewsImage(saved.id, image) : of(saved))),
        map(fromLegacy),
      );
    }
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(clean)], { type: 'application/json' }));
    if (image) form.append('image', image);
    return clean.id ? this.http.put<NewsItem>(`${this.adminApi}/${clean.id}`, form) : this.http.post<NewsItem>(this.adminApi, form);
  }

  /** Publier ou dépublier sans ouvrir le formulaire. */
  setStatus(n: NewsItem, statut: NewsStatus): Observable<NewsItem> {
    return this.save({ ...draftOf(n), statut, datePublication: statut === 'PUBLIEE' ? n.datePublication : null }, null);
  }

  /** PATCH /api/admin/actualites/{id}/une { aLaUne } — une seule actualité à la une à la fois. */
  feature(n: NewsItem, aLaUne: boolean): Observable<NewsItem> {
    return this.fromMock(m => m.mockNewsFeature(n.id, aLaUne))
      ?? this.http.patch<NewsItem>(`${this.adminApi}/${n.id}/une`, { aLaUne });
  }

  /** PATCH /api/admin/actualites/{id}/decision { statut, motif } — validation ou rejet (motif obligatoire). */
  decide(n: NewsItem, statut: NewsDecision, motif: string | null): Observable<NewsItem> {
    const mock = this.fromMock(m => m.mockNewsDecide(n.id, statut === 'PUBLIEE', motif));
    if (mock) return mock;
    if (!environment.newsApi) {
      this.legacy$ = null;
      const req$ = statut === 'PUBLIEE' ? this.moderator.validateNews(n.id) : this.moderator.rejectNews(n.id, motif ?? '');
      return req$.pipe(map(fromLegacy));
    }
    return this.http.patch<NewsItem>(`${this.adminApi}/${n.id}/decision`, { statut, motif });
  }

  /** DELETE /api/admin/actualites/{id} (ancien modèle : /api/moderateur/news/{id}). */
  remove(id: number): Observable<void> {
    const mock = this.fromMock(m => m.mockNewsDelete(id));
    if (mock) return mock;
    this.legacy$ = null;
    return environment.newsApi
      ? this.http.delete<void>(`${this.adminApi}/${id}`)
      : this.moderator.deleteNews(id).pipe(map(() => undefined));
  }

  /** Éléments du site proposés comme « élément lié ». */
  linkOptions(type: NewsLinkType): Observable<NewsLinkOption[]> {
    const mock = this.fromMock(m => m.mockNewsLinkOptions(type));
    if (mock) return mock;
    const safe = (o: Observable<NewsLinkOption[]>) => o.pipe(catchError(() => of([] as NewsLinkOption[])));
    switch (type) {
      case 'CHERCHEUR':
        return safe(this.researchers.list().pipe(map(l => l.map(r => ({ ref: r.slug, titre: `${r.prenom} ${r.nom}`, detail: r.axes[0]?.nom ?? '' })))));
      case 'PROJET':
        return safe(this.projects.adminList().pipe(map(l => l.map(p => ({ ref: p.slug, titre: p.acronyme ? `${p.acronyme} : ${p.titre}` : p.titre, detail: p.programme ?? '' })))));
      case 'EVENEMENT':
        return safe(this.events.adminList().pipe(map(l => l.map(e => ({ ref: e.slug, titre: e.titre, detail: e.debut.slice(0, 10) })))));
      case 'PUBLICATION':
        return safe(this.publications.listerPubliees().pipe(map(l => l.map(p => ({ ref: String(p.id), titre: p.titre, detail: String(p.anneePublication ?? '') })))));
    }
  }

  /** Ancien endpoint, converti au nouveau format (mis en cache jusqu'à la prochaine écriture). */
  private legacy(fresh = false): Observable<NewsItem[]> {
    if (fresh || !this.legacy$) {
      this.legacy$ = this.moderator.getAllNews().pipe(
        map(list => list.map(fromLegacy)),
        catchError(err => { this.legacy$ = null; throw err; }),
        shareReplay(1),
      );
    }
    return this.legacy$;
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!this.mocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/news.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
