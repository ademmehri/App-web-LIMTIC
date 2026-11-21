import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { LegalBundle, LegalCode, LegalComplements, LegalDocument, LegalPageUpdate } from '../models/legal.model';

type MockModule = typeof import('../mocks/legal.mock');

/** Pages légales. En développement, `environment.useMocks` utilise `src/app/mocks/legal.mock.ts`. */
@Injectable({ providedIn: 'root' })
export class LegalService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/pages-legales`;
  private readonly adminApi = `${environment.apiUrl}/admin/pages-legales`;

  /** GET /api/pages-legales/{code} — contenu vide tant que la page n'est pas validée et publiée. */
  get(code: LegalCode): Observable<LegalBundle> {
    return this.fromMock(m => m.mockLegalPublic(code)) ?? this.http.get<LegalBundle>(`${this.api}/${code}`);
  }

  /** GET /api/admin/pages-legales/{code} — page complète, quel que soit son statut. */
  adminGet(code: LegalCode): Observable<LegalBundle> {
    return this.fromMock(m => m.mockLegalAdmin(code)) ?? this.http.get<LegalBundle>(`${this.adminApi}/${code}`);
  }

  /** PUT /api/admin/pages-legales/{code} — date de mise à jour et version ajoutées par le serveur à la publication. */
  save(code: LegalCode, update: LegalPageUpdate): Observable<LegalDocument> {
    return this.fromMock(m => m.mockLegalSave(code, update)) ?? this.http.put<LegalDocument>(`${this.adminApi}/${code}`, update);
  }

  /** PUT /api/admin/pages-legales/complements — hébergeur, déclaration INPDP, durées de conservation. */
  saveComplements(c: LegalComplements): Observable<LegalComplements> {
    return this.fromMock(m => m.mockLegalComplements(c)) ?? this.http.put<LegalComplements>(`${this.adminApi}/complements`, c);
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/legal.mock')).pipe(map(pick), delay(this.isServer ? 0 : 200), finalize(done));
  }
}
