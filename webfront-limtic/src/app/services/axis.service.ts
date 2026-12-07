import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, forkJoin, from, map, switchMap } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  AxesOverview, AxisDetail, AxisNews, AxisProject, AxisPublication, AxisUpdate,
} from '../models/axis.model';
import { ResearcherSummary } from '../models/researcher.model';
import { Student } from '../models/student.model';
import { Partner } from '../data/partners';
import { ResponseStatus, endpointMissing, idFromSlug, notFound } from './api/api-helpers';
import { MembersApi } from './api/members-api.service';
import {
  AxeDetailDto, axisSlug, toAxisSummary, toDoctorant, toMasterien, toResearcherSummary,
} from './api/members.api';
import { toResearcherPublication } from './api/publications.api';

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
  private readonly membersApi = inject(MembersApi);
  private readonly status = inject(ResponseStatus);
  private readonly real = environment.membersApi;

  /** Listes publiques croisées pour les compteurs et les responsables (partie Iheb). */
  private context() {
    return forkJoin({
      chercheurs: this.membersApi.chercheurs(),
      doctorants: this.membersApi.doctorants(),
      masteriens: this.membersApi.masteriens(),
    }).pipe(map(c => ({ ...c, byId: new Map(c.chercheurs.map(r => [r.id, toResearcherSummary(r)])) })));
  }

  /** GET /api/axes — liste, compteurs par axe et totaux du laboratoire. */
  /** GET /api/public/axes ; publications et projets par axe ne sont pas fournis (compteurs à null). */
  list(): Observable<AxesOverview> {
    if (this.real) {
      return forkJoin([this.membersApi.axes(), this.context()]).pipe(map(([axes, c]) => ({
        axes: axes.map(a => toAxisSummary(a, c.byId, c.doctorants, c.masteriens)),
        totaux: {
          chercheurs: c.chercheurs.filter(r => r.statut !== 'RETRAITE').length,
          doctorants: c.doctorants.filter(d => d.statut === 'EN_COURS').length,
          publications: null,
        },
      })));
    }
    return this.fromMock(m => m.mockAxes()) ?? this.http.get<AxesOverview>(`${this.api}/axes`);
  }

  /** GET /api/axes/{slug} */
  /** GET /api/public/axes/{id} (id extrait du slug `{nom}-{id}`). */
  get(slug: string): Observable<AxisDetail> {
    if (this.real) {
      const id = idFromSlug(slug);
      if (id == null) return notFound<AxisDetail>().pipe(this.status.markNotFound());
      return forkJoin([this.membersApi.axe(id), this.context()]).pipe(
        map(([a, c]) => ({
          ...toAxisSummary(a, c.byId, c.doctorants, c.masteriens),
          presentation: a.presentation ?? null,
          phraseForte: a.phraseForte ? { texte: a.phraseForte.texte, motsEnValeur: a.phraseForte.motsEnValeur ?? [] } : null,
          sousThemes: (a.sousThemes ?? []).map(t => ({
            id: t.id, slug: t.slug, intitule: t.intitule, description: t.description ?? '',
            motsCles: t.motsCles ?? [], ordre: t.ordre, nbPublications: 0,
          })),
          galerie: (a.galerie ?? []).map(g => ({
            id: g.id, url: g.url, alt: g.alt, titre: g.titre ?? '', annee: g.annee, legende: g.legende, ordre: g.ordre,
          })),
          apercuMembres: (a.membres ?? []).map(m => c.byId.get(m.id))
            .filter((r): r is ResearcherSummary => !!r)
            .map(r => ({ prenom: r.prenom, nom: r.nom, photoUrl: r.photoUrl })),
        })),
        this.status.markNotFound(),
      );
    }
    return this.fromMock(m => m.mockAxis(slug))
      ?? this.http.get<AxisDetail>(`${this.api}/axes/${encodeURIComponent(slug)}`);
  }

  /** GET /api/axes/{slug}/membres?type=chercheurs|doctorants|masteriens */
  members(slug: string, type: 'chercheurs'): Observable<ResearcherSummary[]>;
  members(slug: string, type: 'doctorants' | 'masteriens'): Observable<Student[]>;
  members(slug: string, type: MemberType): Observable<(ResearcherSummary | Student)[]> {
    if (this.real) {
      const id = idFromSlug(slug);
      if (id == null) return notFound();
      if (type === 'chercheurs') {
        return forkJoin([this.membersApi.axe(id), this.context()]).pipe(map(([a, c]) => (a.membres ?? [])
          .map(m => c.byId.get(m.id))
          .filter((r): r is ResearcherSummary => !!r)));
      }
      return this.context().pipe(map(c => type === 'doctorants'
        ? c.doctorants.filter(d => d.axe?.id === id && d.statut !== 'ABANDON').map(d => toDoctorant(d))
        : c.masteriens.filter(m => m.axe?.id === id).map(m => toMasterien(m))));
    }
    return this.fromMock(m => m.mockMembers(slug, type))
      ?? this.http.get<(ResearcherSummary | Student)[]>(`${this.api}/axes/${encodeURIComponent(slug)}/membres`, { params: { type } });
  }

  /** GET /api/public/axes/{id}/publications — les plus récentes d'abord. */
  publications(slug: string): Observable<AxisPublication[]> {
    if (this.real) {
      const id = idFromSlug(slug);
      return id == null ? notFound() : this.membersApi.publications('axes', id).pipe(map(l => l.map(toResearcherPublication)));
    }
    return this.fromMock(m => m.mockAxisPublications(slug))
      ?? this.http.get<AxisPublication[]>(`${this.api}/publications`, { params: { axe: slug } });
  }

  /** GET /api/projets?axe={slug} */
  projects(slug: string): Observable<AxisProject[]> {
    if (this.real) return endpointMissing('GET /api/public/axes/{id}/projets');
    return this.fromMock(m => m.mockAxisProjects(slug))
      ?? this.http.get<AxisProject[]>(`${this.api}/projets`, { params: { axe: slug } });
  }

  /** GET /api/evenements?axe={slug} */
  news(slug: string): Observable<AxisNews[]> {
    if (this.real) return endpointMissing('GET /api/public/axes/{id}/actualites');
    return this.fromMock(m => m.mockAxisNews(slug))
      ?? this.http.get<AxisNews[]>(`${this.api}/evenements`, { params: { axe: slug } });
  }

  /** GET /api/partenaires?axe={slug} */
  partners(slug: string): Observable<Partner[]> {
    if (this.real) return endpointMissing('GET /api/public/axes/{id}/partenaires');
    return this.fromMock(m => m.mockAxisPartners(slug))
      ?? this.http.get<Partner[]>(`${this.api}/partenaires`, { params: { axe: slug } });
  }

  /**
   * PUT /api/admin/axes/{id} — multipart : `donnees` (JSON AxisUpdate),
   * `imagePrincipale`, `imageSecondaire` et `galerie[]` (fichiers facultatifs).
   */
  save(axis: AxisDetail, update: AxisUpdate, files: { main: File | null; second: File | null; gallery: File[] }): Observable<AxisDetail> {
    if (!this.real) {
      const mock = this.fromMock(m => m.mockSaveAxis(axis.slug, update));
      if (mock) return mock;
    }
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(update)], { type: 'application/json' }));
    if (files.main) form.append('imagePrincipale', files.main);
    if (files.second) form.append('imageSecondaire', files.second);
    for (const f of files.gallery) form.append('galerie', f);
    const put = this.http.put<AxeDetailDto>(`${this.api}/admin/axes/${axis.id}`, form);
    // La réponse est l'axe public ; on le relit comme la page publique (compteurs, avatars).
    return this.real ? put.pipe(switchMap(a => this.get(axisSlug(a)))) : put as unknown as Observable<AxisDetail>;
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/axes.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
