import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuditDetail, AuditEntry, AuditPage, AuditQuery, AuditUser } from '../models/audit.model';

type MockModule = typeof import('../mocks/audit.mock');

/** Journal d'audit, en lecture seule. En développement, `environment.useMocks` utilise `src/app/mocks/audit.mock.ts`. */
@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/admin/audit`;

  /** GET /api/admin/audit/recent?limite= — dernières actions, de la plus récente à la plus ancienne. */
  recent(limit: number): Observable<AuditEntry[]> {
    return this.fromMock(m => m.mockAuditRecent(limit))
      ?? this.http.get<AuditEntry[]>(`${this.api}/recent`, { params: { limite: limit } });
  }

  /** GET /api/admin/audit?q=&action=&type=&utilisateur=&role=&element=&du=&au=&tri=&page=&taille= */
  search(query: AuditQuery): Observable<AuditPage> {
    return this.fromMock(m => m.mockAuditPage(query))
      ?? this.http.get<AuditPage>(this.api, { params: toParams(query) });
  }

  /** GET /api/admin/audit/{id} — avec `avant` et `apres` pour une modification. */
  detail(id: number): Observable<AuditDetail> {
    return this.fromMock(m => m.mockAuditDetail(id))
      ?? this.http.get<AuditDetail>(`${this.api}/${id}`);
  }

  /** GET /api/admin/audit/utilisateurs — options du filtre « Utilisateur ». */
  users(): Observable<AuditUser[]> {
    return this.fromMock(m => m.mockAuditUsers())
      ?? this.http.get<AuditUser[]>(`${this.api}/utilisateurs`);
  }

  /** GET /api/admin/audit/export — CSV de toutes les lignes correspondant aux filtres. */
  export(query: AuditQuery): Observable<Blob> {
    return this.fromMock(m => m.mockAuditExport(query))
      ?? this.http.get(`${this.api}/export`, { params: toParams({ ...query, page: 0, taille: 0 }, true), responseType: 'blob' });
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (environment.auditApi || !environment.useMocks) return null;
    return from(import('../mocks/audit.mock')).pipe(map(pick), delay(300));
  }
}

function toParams(q: AuditQuery, noPaging = false): HttpParams {
  let params = new HttpParams();
  for (const [k, v] of Object.entries(q)) {
    if (noPaging && (k === 'page' || k === 'taille')) continue;
    if (v !== '' && v !== null && v !== undefined) params = params.set(k, String(v));
  }
  return params;
}
