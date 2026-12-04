import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

import { environment } from '../../environments/environment';

/** GET /api/public/stats : chiffres clés calculés par le serveur (null = donnée non disponible). */
export interface PublicStats {
  chercheurs: number | null;
  doctorants: number | null;
  publications: number | null;
  projets: number | null;
  thesesSoutenues: number | null;
  axes: number | null;
  paysPartenaires: number | null;
}

/** Source unique des chiffres publics (accueil, présentation du laboratoire). */
@Injectable({ providedIn: 'root' })
export class PublicStatsService {
  private readonly http = inject(HttpClient);

  /** Flux neuf à chaque appel (pas de chiffre périmé entre deux navigations), partagé entre ses abonnés. */
  stats(): Observable<PublicStats> {
    return this.http.get<PublicStats>(`${environment.apiUrl}/public/stats`).pipe(shareReplay({ bufferSize: 1, refCount: false }));
  }
}
