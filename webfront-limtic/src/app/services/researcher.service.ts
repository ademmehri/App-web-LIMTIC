import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, forkJoin, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  CoAuthor, ResearcherProfile, ResearcherProject, ResearcherPublication, ResearcherSummary,
  Supervision,
} from '../models/researcher.model';
import { ResponseStatus, endpointMissing, idFromSlug, notFound } from './api/api-helpers';
import { MembersApi } from './api/members-api.service';
import { ChercheurDetailDto, toResearcherProfile, toResearcherSummary, toSupervisions } from './api/members.api';
import { toResearcherPublication } from './api/publications.api';

type MockModule = typeof import('../mocks/researchers.mock');

/**
 * Chercheurs publics.
 * - `environment.membersApi` : API de la partie Iheb (`/api/public/chercheurs`, `/{id}`,
 *   `/api/public/doctorants?directeurId=`, `/masteriens?encadrantId=`), adaptée par `members.api.ts`.
 *   Le slug d'une fiche est `{nom-prenom}-{id}` ; un ancien slug sans identifiant renvoie un 404.
 * - sinon, en développement, `environment.useMocks` bascule sur le jeu fictif de `src/app/mocks/`.
 */
@Injectable({ providedIn: 'root' })
export class ResearcherService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/chercheurs`;
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = inject(MembersApi);
  private readonly status = inject(ResponseStatus);
  private readonly real = environment.membersApi;

  /**
   * Chercheurs proposables dans l'espace membres (encadrants, auteurs, intervenants) : tous, fiche validée ou non
   * (GET /api/membres/chercheurs). Hors API des membres, même liste que `list()`.
   */
  listForMembers(): Observable<ResearcherSummary[]> {
    if (this.real) return this.api.chercheursDuLabo().pipe(map(list => list.map(toResearcherSummary)));
    return this.list();
  }

  /** GET /api/public/chercheurs — le filtrage se fait côté client (effectif réduit). */
  list(): Observable<ResearcherSummary[]> {
    if (this.real) return this.api.chercheurs().pipe(map(list => list.map(toResearcherSummary)));
    return this.fromMock(m => m.mockResearchers())
      ?? this.http.get<ResearcherSummary[]>(this.base);
  }

  /** GET /api/public/chercheurs/{id} (id extrait du slug) */
  profile(slug: string): Observable<ResearcherProfile> {
    if (this.real) {
      const id = idFromSlug(slug);
      return (id == null ? notFound<ChercheurDetailDto>() : this.api.chercheur(id)).pipe(
        map(toResearcherProfile),
        this.status.markNotFound(),
      );
    }
    return this.fromMock(m => m.mockProfile(slug))
      ?? this.http.get<ResearcherProfile>(`${this.base}/${encodeURIComponent(slug)}`);
  }

  /** GET /api/public/chercheurs/{id}/publications : publications validées dont il est auteur. */
  publications(slug: string): Observable<ResearcherPublication[]> {
    if (this.real) {
      const id = idFromSlug(slug);
      return id == null ? notFound() : this.api.publications('chercheurs', id).pipe(map(l => l.map(toResearcherPublication)));
    }
    return this.fromMock(m => m.mockPublications(slug))
      ?? this.http.get<ResearcherPublication[]>(`${this.base}/${encodeURIComponent(slug)}/publications`);
  }

  /** Encadrements : listes publiques des doctorants et mastériens filtrées sur le chercheur. */
  supervisions(slug: string): Observable<Supervision[]> {
    if (this.real) {
      const id = idFromSlug(slug);
      if (id == null) return notFound();
      return forkJoin([this.api.doctorants({ directeurId: id }), this.api.masteriens({ encadrantId: id })])
        .pipe(map(([docs, masters]) => toSupervisions(id, docs, masters)));
    }
    return this.fromMock(m => m.mockSupervisions(slug))
      ?? this.http.get<Supervision[]>(`${this.base}/${encodeURIComponent(slug)}/encadrements`);
  }

  /** Projets d'un chercheur : aucun endpoint (les projets n'ont pas encore d'équipe côté back). */
  projects(slug: string): Observable<ResearcherProject[]> {
    if (this.real) return endpointMissing('GET /api/public/chercheurs/{id}/projets');
    return this.fromMock(m => m.mockProjects(slug))
      ?? this.http.get<ResearcherProject[]>(`${this.base}/${encodeURIComponent(slug)}/projets`);
  }

  /** Co-auteurs : aucun endpoint (dépend des auteurs multiples des publications). */
  coAuthors(slug: string): Observable<CoAuthor[]> {
    if (this.real) return endpointMissing('GET /api/public/chercheurs/{id}/co-auteurs');
    return this.fromMock(m => m.mockCoAuthors(slug))
      ?? this.http.get<CoAuthor[]>(`${this.base}/${encodeURIComponent(slug)}/co-auteurs`);
  }

  /** Données fictives chargées à la demande : jamais incluses dans le bundle principal. */
  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    // Le rendu serveur attend la fin de la tâche, comme pour une requête HttpClient
    const done = this.pending.add();
    return from(import('../mocks/researchers.mock')).pipe(
      map(pick),
      delay(this.isServer ? 0 : 300),
      finalize(done),
    );
  }
}
