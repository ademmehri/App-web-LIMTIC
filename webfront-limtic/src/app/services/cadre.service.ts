import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { Cadre, CadreInput } from '../models/cadre.model';

type MockModule = typeof import('../mocks/cadres.mock');

/** Cadres équivalents assistant. En développement, `environment.useMocks` utilise `src/app/mocks/cadres.mock.ts`. */
@Injectable({ providedIn: 'root' })
export class CadreService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/admin/cadres`;

  /** GET /api/admin/cadres */
  list(): Observable<Cadre[]> {
    return this.fromMock(m => m.mockCadres()) ?? this.http.get<Cadre[]>(this.api);
  }

  /** POST /api/admin/cadres */
  create(input: CadreInput): Observable<Cadre> {
    return this.fromMock(m => m.mockCreateCadre(input)) ?? this.http.post<Cadre>(this.api, input);
  }

  /** PUT /api/admin/cadres/{id} */
  update(id: number, input: CadreInput): Observable<Cadre> {
    return this.fromMock(m => m.mockUpdateCadre(id, input)) ?? this.http.put<Cadre>(`${this.api}/${id}`, input);
  }

  /** DELETE /api/admin/cadres/{id} */
  remove(id: number): Observable<void> {
    return this.fromMock(m => m.mockDeleteCadre(id)) ?? this.http.delete<void>(`${this.api}/${id}`);
  }

  /** POST /api/admin/cadres/{id}/photo (multipart `photo`) */
  uploadPhoto(id: number, photo: File): Observable<{ photoUrl: string }> {
    const mock = this.fromMock(() => ({ photoUrl: URL.createObjectURL(photo) }));
    if (mock) return mock;
    const form = new FormData();
    form.append('photo', photo);
    return this.http.post<{ photoUrl: string }>(`${this.api}/${id}/photo`, form);
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/cadres.mock')).pipe(map(pick), delay(250));
  }
}
