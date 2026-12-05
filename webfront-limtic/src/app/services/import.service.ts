import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, exhaustMap, from, map, takeWhile, timer } from 'rxjs';

import { environment } from '../../environments/environment';
import { ImportRequest, ImportTask, ImportType, ImportVerification } from '../models/import.model';

type MockModule = typeof import('../mocks/import.mock');

/**
 * Import de données (POST /api/import/{type}/verification, POST /api/import/{type}, GET /api/import/taches/{id},
 * DELETE /api/import/{id}). `environment.importApi` (prioritaire) : vrai back, vérification contre la base ;
 * sinon, en développement, `environment.useMocks` utilise `src/app/mocks/import.mock.ts`.
 */
@Injectable({ providedIn: 'root' })
export class ImportService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/import`;

  /** POST /api/import/{type}/verification — validation finale par le serveur, sans rien enregistrer. */
  verify(type: ImportType, req: ImportRequest): Observable<ImportVerification> {
    return this.fromMock(m => m.mockVerify(req), 700)
      ?? this.http.post<ImportVerification>(`${this.api}/${type}/verification`, req);
  }

  /** POST /api/import/{type} — lance l'import, renvoie l'identifiant de la tâche. */
  start(type: ImportType, req: ImportRequest): Observable<{ tacheId: string }> {
    return this.fromMock(m => m.mockStart(req))
      ?? this.http.post<{ tacheId: string }>(`${this.api}/${type}`, req);
  }

  /** GET /api/import/taches/{id}, interrogé jusqu'à la fin de la tâche. */
  watch(tacheId: string): Observable<ImportTask> {
    return timer(0, 700).pipe(
      exhaustMap(() => this.fromMock(m => m.mockTask(tacheId), 0) ?? this.http.get<ImportTask>(`${this.api}/taches/${tacheId}`)),
      takeWhile(t => t.statut === 'EN_COURS', true),
    );
  }

  /** DELETE /api/import/{id} — annule l'import (24 h) : supprime les fiches qu'il a créées. */
  cancel(importId: number): Observable<void> {
    return this.fromMock(m => m.mockCancel(importId))
      ?? this.http.delete<void>(`${this.api}/${importId}`);
  }

  private fromMock<T>(pick: (m: MockModule) => T, ms = 300): Observable<T> | null {
    if (environment.importApi || !environment.useMocks) return null;
    return from(import('../mocks/import.mock')).pipe(map(pick), delay(ms));
  }
}
