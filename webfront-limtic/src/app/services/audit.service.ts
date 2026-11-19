import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuditEntry, AuditPage } from '../models/audit.model';

type MockModule = typeof import('../mocks/admin.mock');

/** Journal d'audit. En développement, `environment.useMocks` utilise `src/app/mocks/admin.mock.ts`. */
@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/admin/audit`;

  /** GET /api/admin/audit/recent?limite= — dernières actions, de la plus récente à la plus ancienne. */
  recent(limit: number): Observable<AuditEntry[]> {
    return this.fromMock(m => m.mockAuditRecent(limit))
      ?? this.http.get<AuditEntry[]>(`${this.api}/recent`, { params: { limite: limit } });
  }

  /** GET /api/admin/audit?page=&taille= */
  page(page: number, taille: number): Observable<AuditPage> {
    return this.fromMock(m => m.mockAuditPage(page, taille))
      ?? this.http.get<AuditPage>(this.api, { params: { page, taille } });
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/admin.mock')).pipe(map(pick), delay(250));
  }
}
