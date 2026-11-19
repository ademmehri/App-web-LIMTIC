import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { LabDirector, LabDirectorUpdate } from '../models/director.model';

type MockModule = typeof import('../mocks/director.mock');

/**
 * Direction du laboratoire : contenu public et mise à jour (administration).
 * En développement, `environment.useMocks` utilise les données de `src/app/mocks/`.
 */
@Injectable({ providedIn: 'root' })
export class DirectorService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));

  /** GET /api/laboratoire/directeur */
  get(): Observable<LabDirector> {
    return this.fromMock(m => m.mockDirector())
      ?? this.http.get<LabDirector>(`${environment.apiUrl}/laboratoire/directeur`);
  }

  /**
   * PUT /api/admin/laboratoire/directeur — multipart :
   * `donnees` (JSON LabDirectorUpdate), `signature` et `portrait` (fichiers facultatifs).
   */
  save(update: LabDirectorUpdate, signature: File | null, portrait: File | null): Observable<LabDirector> {
    const mock = this.fromMock(m => m.mockSaveDirector(update));
    if (mock) return mock;
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(update)], { type: 'application/json' }));
    if (signature) form.append('signature', signature);
    if (portrait) form.append('portrait', portrait);
    return this.http.put<LabDirector>(`${environment.apiUrl}/admin/laboratoire/directeur`, form);
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/director.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
