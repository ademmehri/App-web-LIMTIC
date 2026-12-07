import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, catchError, delay, finalize, forkJoin, from, map, of, shareReplay, switchMap } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Deliverable, DeliverablePatch, LegacyProject, LegacyProjectDto, ProjectPage, ProjectQuery, ProjectStats, ResearchProject,
} from '../models/project.model';
import { DEFAULT_QUERY } from '../projects/project-filter-state';
import { isPending, pendingFile } from '../shared/pending-uploads';
import { ResponseStatus } from './api/api-helpers';
import { MembersApi } from './api/members-api.service';
import {
  fromLegacy, homeSelection, normalizeProject, publicView, queryProjects, relatedOf, statsOf, toLegacyDto,
} from '../projects/project-utils';

type MockModule = typeof import('../mocks/projects.mock');

/**
 * Projets de recherche.
 * - `environment.useMocks` : données fictives de `src/app/mocks/projects.mock.ts` ;
 * - `environment.projectsApi` : endpoints cibles (/api/projets, /api/admin/projets) ;
 * - sinon : endpoints actuels /api/moderateur/projects et /featured, filtrés côté navigateur.
 */
@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);
  /** Statut HTTP 404 de la réponse SSR pour un projet introuvable. */
  private readonly status = inject(ResponseStatus);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/projets`;
  private readonly adminApi = `${environment.apiUrl}/admin/projets`;
  private readonly legacyApi = `${environment.apiUrl}/moderateur/projects`;
  private readonly membersApi = inject(MembersApi);

  /** Axes publics (id, nom) : relient les noms d'axes d'un projet à leur page. */
  private axes(): Observable<{ id: number; nom: string }[]> {
    return environment.membersApi ? this.membersApi.axes().pipe(catchError(() => of([]))) : of([]);
  }

  /** Données fictives : `useMocks`, sauf si les projets passent par le vrai back (`moderatorProjectsApi`). */
  private readonly mocks = environment.useMocks && !environment.moderatorProjectsApi;

  /** Le back accepte-t-il les champs enrichis (type, équipe, lots…) ? */
  readonly richFields = this.mocks || environment.projectsApi;

  /** GET /api/projets?statut=&type=&programme=&axe=&annee=&pays=&q=&tri=&page= */
  list(q: ProjectQuery): Observable<ProjectPage> {
    const mock = this.fromMock(m => m.mockList(q));
    if (mock) return mock;
    if (!environment.projectsApi) return this.legacy().pipe(map(list => queryProjects(list, q)));
    const params: Record<string, string> = { statut: q.statut, tri: q.tri, page: String(q.page) };
    for (const k of ['type', 'programme', 'axe', 'annee', 'pays'] as const) if (q[k]) params[k] = q[k];
    if (q.q.trim()) params['q'] = q.q.trim();
    return this.http.get<ProjectPage>(this.api, { params }).pipe(map(p => ({ ...p, items: p.items.map(normalizeProject) })));
  }

  /** GET /api/projets/{slug} (ou un projet de l'ancien format, retrouvé par son identifiant). */
  get(slug: string): Observable<ResearchProject> {
    const mock = this.fromMock(m => m.mockGet(slug));
    if (mock) return mock;
    if (!environment.projectsApi) {
      return this.legacy().pipe(map(list => {
        const p = list.find(x => x.slug === slug || String(x.id) === slug.split('-').pop());
        if (!p) {
          this.status.notFound();
          throw new Error('404');
        }
        return p;
      }));
    }
    return this.http.get<ResearchProject>(`${this.api}/${encodeURIComponent(slug)}`).pipe(
      this.status.markNotFound(),
      map(p => publicView(normalizeProject(p))),
    );
  }

  /** GET /api/projets/{slug}/lies : même axe ou même programme. */
  related(slug: string): Observable<ResearchProject[]> {
    const mock = this.fromMock(m => m.mockRelated(slug));
    if (mock) return mock;
    if (!environment.projectsApi) {
      return this.legacy().pipe(map(list => {
        const p = list.find(x => x.slug === slug);
        return p ? relatedOf(list, p) : [];
      }));
    }
    return this.http.get<ResearchProject[]>(`${this.api}/${encodeURIComponent(slug)}/lies`).pipe(map(l => l.map(normalizeProject)));
  }

  /** Accueil : mis en avant (GET …/featured), complétés par les plus récents, 6 au plus. */
  featured(): Observable<ResearchProject[]> {
    const mock = this.fromMock(m => m.mockFeatured());
    if (mock) return mock;
    if (!environment.projectsApi) {
      return forkJoin({ featured: this.http.get<LegacyProject[]>(`${this.legacyApi}/featured`), all: this.legacy(), axes: this.axes() }).pipe(
        map(({ featured, all, axes }) => {
          const ids = new Set(featured.map(p => p.id));
          return [...featured.map(p => fromLegacy(p, axes)), ...homeSelection(all.filter(p => !ids.has(p.id)))].slice(0, 6);
        }),
      );
    }
    return this.http.get<ResearchProject[]>(`${this.api}/a-la-une`).pipe(map(l => l.map(normalizeProject)));
  }

  /** GET /api/projets/stats ; sinon calculés à partir de la liste (`null` si la donnée manque). */
  stats(): Observable<ProjectStats> {
    const mock = this.fromMock(m => m.mockStats());
    if (mock) return mock;
    if (!environment.projectsApi) return this.legacy().pipe(map(list => statsOf(list)));
    return this.http.get<ProjectStats>(`${this.api}/stats`);
  }

  /** Nombre de projets publics (chiffres clés du hero). */
  count(): Observable<number> {
    return this.list({ ...DEFAULT_QUERY, page: 1 }).pipe(map(p => p.total));
  }

  // ── Administration ─────────────────────────────────────────────────
  /**
   * GET /api/admin/projets (tous, y compris internes et suspendus). API actuelle : GET /api/moderateur/projects/gestion,
   * qui ajoute les projets en attente de validation ou rejetés (tous pour l'administration, les siens pour un chercheur).
   */
  adminList(): Observable<ResearchProject[]> {
    const mock = this.fromMock(m => m.mockAdminList());
    if (mock) return mock;
    if (!environment.projectsApi) {
      return forkJoin([this.http.get<LegacyProject[]>(`${this.legacyApi}/gestion`), this.axes()]).pipe(map(([l, axes]) => l.map(p => fromLegacy(p, axes))));
    }
    return this.http.get<ResearchProject[]>(this.adminApi).pipe(map(l => l.map(normalizeProject)));
  }

  /** GET /api/admin/projets/{id} */
  adminGet(id: number): Observable<ResearchProject> {
    const mock = this.fromMock(m => m.mockAdminGet(id));
    if (mock) return mock;
    if (!environment.projectsApi) {
      return forkJoin([this.http.get<LegacyProject>(`${this.legacyApi}/${id}`), this.axes()]).pipe(map(([p, axes]) => fromLegacy(p, axes)));
    }
    return this.http.get<ResearchProject>(`${this.adminApi}/${id}`).pipe(map(normalizeProject));
  }

  /**
   * POST/PUT /api/admin/projets (multipart : `donnees` JSON, `image`, `logo_{n}` pour le n-ième partenaire).
   * Les fichiers choisis (aperçus `blob:`) sont joints, et leur adresse vaut `null` dans `donnees`.
   * Avec l'API actuelle : POST/PUT /api/moderateur/projects, JSON (sans fichier) : identité, financement, budget,
   * coordinateur, équipe, partenaires et axes (BUG-21) ; objectifs, lots et publications liées ne sont pas enregistrés.
   */
  save(p: ResearchProject): Observable<ResearchProject> {
    const mock = this.fromMock(m => m.mockSave(p));
    if (mock) return mock;
    if (!environment.projectsApi) {
      // Image : aperçu local → null (inchangée, le fichier part ensuite sur POST /{id}/image) ; retirée → '' ;
      // adresse déjà enregistrée → renvoyée telle quelle.
      const image = pendingFile(p.imageUrl);
      const dto: LegacyProjectDto = toLegacyDto(p, isPending(p.imageUrl) ? null : (p.imageUrl ?? ''));
      const req = p.id ? this.http.put<LegacyProject>(`${this.legacyApi}/${p.id}`, dto) : this.http.post<LegacyProject>(this.legacyApi, dto);
      const saved = image
        ? req.pipe(switchMap(r => {
            const form = new FormData();
            form.append('image', image);
            return this.http.post<LegacyProject>(`${this.legacyApi}/${r.id}/image`, form);
          }))
        : req;
      return forkJoin([saved, this.axes()]).pipe(map(([r, axes]) => fromLegacy(r, axes)));
    }
    const form = new FormData();
    const data: ResearchProject = {
      ...p,
      imageUrl: isPending(p.imageUrl) ? null : p.imageUrl,
      partenaires: p.partenaires.map(x => ({ ...x, logoUrl: isPending(x.logoUrl) ? null : x.logoUrl })),
      publications: [],
    };
    form.append('donnees', new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const image = pendingFile(p.imageUrl);
    if (image) form.append('image', image);
    p.partenaires.forEach((x, i) => {
      const logo = pendingFile(x.logoUrl);
      if (logo) form.append(`logo_${i}`, logo);
    });
    const req = p.id ? this.http.put<ResearchProject>(`${this.adminApi}/${p.id}`, form) : this.http.post<ResearchProject>(this.adminApi, form);
    return req.pipe(map(normalizeProject));
  }

  /** DELETE /api/admin/projets/{id} (ancien : DELETE /api/moderateur/projects/{id}). */
  remove(id: number): Observable<void> {
    const mock = this.fromMock(m => m.mockDelete(id));
    if (mock) return mock;
    const url = environment.projectsApi ? `${this.adminApi}/${id}` : `${this.legacyApi}/${id}`;
    return this.http.delete(url).pipe(map(() => undefined));
  }

  /** POST /api/moderateur/projects/{id}/valider (administration, direction) : le projet est publié. */
  validate(id: number): Observable<ResearchProject> {
    return forkJoin([this.http.post<LegacyProject>(`${this.legacyApi}/${id}/valider`, {}), this.axes()]).pipe(map(([r, axes]) => fromLegacy(r, axes)));
  }

  /** POST /api/moderateur/projects/{id}/rejeter { motif } : le projet repasse en brouillon, le motif est montré à son auteur. */
  reject(id: number, motif: string): Observable<ResearchProject> {
    return forkJoin([this.http.post<LegacyProject>(`${this.legacyApi}/${id}/rejeter`, { motif }), this.axes()]).pipe(map(([r, axes]) => fromLegacy(r, axes)));
  }

  /** PATCH /api/admin/projets/{id}/livrables/{livrableId} { statut?, avancement? } (Kanban). */
  patchDeliverable(projectId: number, id: number, patch: DeliverablePatch): Observable<Deliverable> {
    return this.fromMock(m => m.mockPatchDeliverable(projectId, id, patch))
      ?? this.http.patch<Deliverable>(`${this.adminApi}/${projectId}/livrables/${id}`, patch);
  }

  /** POST /api/admin/projets/{id}/lots/{lotId}/livrables ou PUT …/livrables/{livrableId}. */
  saveDeliverable(projectId: number, lotId: number, d: Deliverable): Observable<Deliverable> {
    const mock = this.fromMock(m => m.mockSaveDeliverable(projectId, lotId, d));
    if (mock) return mock;
    return d.id > 0
      ? this.http.put<Deliverable>(`${this.adminApi}/${projectId}/livrables/${d.id}`, { ...d, lotId })
      : this.http.post<Deliverable>(`${this.adminApi}/${projectId}/lots/${lotId}/livrables`, d);
  }

  /** DELETE /api/admin/projets/{id}/livrables/{livrableId} */
  removeDeliverable(projectId: number, id: number): Observable<void> {
    return this.fromMock(m => m.mockDeleteDeliverable(projectId, id))
      ?? this.http.delete(`${this.adminApi}/${projectId}/livrables/${id}`).pipe(map(() => undefined));
  }

  private legacy$: Observable<ResearchProject[]> | null = null;

  /** GET /api/moderateur/projects, partagé le temps d'une navigation. */
  private legacy(): Observable<ResearchProject[]> {
    this.legacy$ ??= forkJoin([this.http.get<LegacyProject[]>(this.legacyApi), this.axes()]).pipe(
      map(([l, axes]) => l.map(p => fromLegacy(p, axes))),
      finalize(() => (this.legacy$ = null)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    return this.legacy$;
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!this.mocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/projects.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
