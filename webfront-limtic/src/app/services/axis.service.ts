import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  AxesOverview, AxisDetail, AxisNews, AxisProject, AxisPublication, AxisUpdate,
} from '../models/axis.model';
import { ResearcherSummary } from '../models/researcher.model';
import { Student } from '../models/student.model';
import { Partner } from '../data/partners';

type MockModule = typeof import('../mocks/axes.mock');
export type MemberType = 'chercheurs' | 'doctorants' | 'masteriens';

/**
 * Axes de recherche (les « Domaines » de l'API).
 * En développement, `environment.useMocks` utilise les données de `src/app/mocks/`.
 */
@Injectable({ providedIn: 'root' })
export class AxisService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = environment.apiUrl;

  /** GET /api/axes — liste, compteurs par axe et totaux du laboratoire. */
  list(): Observable<AxesOverview> {
    return this.fromMock(m => m.mockAxes()) ?? this.http.get<AxesOverview>(`${this.api}/axes`);
  }

  /** GET /api/axes/{slug} */
  get(slug: string): Observable<AxisDetail> {
    return this.fromMock(m => m.mockAxis(slug))
      ?? this.http.get<AxisDetail>(`${this.api}/axes/${encodeURIComponent(slug)}`);
  }

  /** GET /api/axes/{slug}/membres?type=chercheurs|doctorants|masteriens */
  members(slug: string, type: 'chercheurs'): Observable<ResearcherSummary[]>;
  members(slug: string, type: 'doctorants' | 'masteriens'): Observable<Student[]>;
  members(slug: string, type: MemberType): Observable<(ResearcherSummary | Student)[]> {
    return this.fromMock(m => m.mockMembers(slug, type))
      ?? this.http.get<(ResearcherSummary | Student)[]>(`${this.api}/axes/${encodeURIComponent(slug)}/membres`, { params: { type } });
  }

  /** GET /api/publications?axe={slug} — les plus récentes d'abord. */
  publications(slug: string): Observable<AxisPublication[]> {
    return this.fromMock(m => m.mockAxisPublications(slug))
      ?? this.http.get<AxisPublication[]>(`${this.api}/publications`, { params: { axe: slug } });
  }

  /** GET /api/projets?axe={slug} */
  projects(slug: string): Observable<AxisProject[]> {
    return this.fromMock(m => m.mockAxisProjects(slug))
      ?? this.http.get<AxisProject[]>(`${this.api}/projets`, { params: { axe: slug } });
  }

  /** GET /api/evenements?axe={slug} */
  news(slug: string): Observable<AxisNews[]> {
    return this.fromMock(m => m.mockAxisNews(slug))
      ?? this.http.get<AxisNews[]>(`${this.api}/evenements`, { params: { axe: slug } });
  }

  /** GET /api/partenaires?axe={slug} */
  partners(slug: string): Observable<Partner[]> {
    return this.fromMock(m => m.mockAxisPartners(slug))
      ?? this.http.get<Partner[]>(`${this.api}/partenaires`, { params: { axe: slug } });
  }

  /**
   * PUT /api/admin/axes/{id} — multipart : `donnees` (JSON AxisUpdate),
   * `imagePrincipale`, `imageSecondaire` et `galerie[]` (fichiers facultatifs).
   */
  save(axis: AxisDetail, update: AxisUpdate, files: { main: File | null; second: File | null; gallery: File[] }): Observable<AxisDetail> {
    const mock = this.fromMock(m => m.mockSaveAxis(axis.slug, update));
    if (mock) return mock;
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(update)], { type: 'application/json' }));
    if (files.main) form.append('imagePrincipale', files.main);
    if (files.second) form.append('imageSecondaire', files.second);
    for (const f of files.gallery) form.append('galerie', f);
    return this.http.put<AxisDetail>(`${this.api}/admin/axes/${axis.id}`, form);
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/axes.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
