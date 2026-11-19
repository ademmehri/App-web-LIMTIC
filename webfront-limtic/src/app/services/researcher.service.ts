import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  CoAuthor, ResearcherProfile, ResearcherProject, ResearcherPublication, ResearcherSummary,
  Supervision,
} from '../models/researcher.model';

type MockModule = typeof import('../mocks/researchers.mock');

/**
 * Endpoints publics des chercheurs.
 * Tant qu'ils n'existent pas côté back, `environment.useMocks` (développement
 * uniquement) bascule sur le jeu de données fictif de `src/app/mocks/`.
 */
@Injectable({ providedIn: 'root' })
export class ResearcherService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/chercheurs`;
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));

  /** GET /api/chercheurs — le filtrage se fait côté client (effectif réduit). */
  list(): Observable<ResearcherSummary[]> {
    return this.fromMock(m => m.mockResearchers())
      ?? this.http.get<ResearcherSummary[]>(this.base);
  }

  /** GET /api/chercheurs/{slug} */
  profile(slug: string): Observable<ResearcherProfile> {
    return this.fromMock(m => m.mockProfile(slug))
      ?? this.http.get<ResearcherProfile>(`${this.base}/${encodeURIComponent(slug)}`);
  }

  /** GET /api/chercheurs/{slug}/publications */
  publications(slug: string): Observable<ResearcherPublication[]> {
    return this.fromMock(m => m.mockPublications(slug))
      ?? this.http.get<ResearcherPublication[]>(`${this.base}/${encodeURIComponent(slug)}/publications`);
  }

  /** GET /api/chercheurs/{slug}/encadrements */
  supervisions(slug: string): Observable<Supervision[]> {
    return this.fromMock(m => m.mockSupervisions(slug))
      ?? this.http.get<Supervision[]>(`${this.base}/${encodeURIComponent(slug)}/encadrements`);
  }

  /** GET /api/chercheurs/{slug}/projets */
  projects(slug: string): Observable<ResearcherProject[]> {
    return this.fromMock(m => m.mockProjects(slug))
      ?? this.http.get<ResearcherProject[]>(`${this.base}/${encodeURIComponent(slug)}/projets`);
  }

  /** GET /api/chercheurs/{slug}/co-auteurs */
  coAuthors(slug: string): Observable<CoAuthor[]> {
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
