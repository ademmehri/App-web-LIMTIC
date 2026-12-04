import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, from, map, switchMap } from 'rxjs';

import { environment } from '../../environments/environment';
import { Cadre, CadreInput } from '../models/cadre.model';
import { endpointMissing } from './api/api-helpers';
import { cinToSend } from './member-cin.service';
import { MembersApi } from './api/members-api.service';
import { EtablissementRefDto } from './api/members.api';

/** DTO de GET /api/admin/cadres (partie Iheb). */
interface CadreAdminDto {
  id: number; nom: string; prenom: string; cinMasque: string | null; etablissement: EtablissementRefDto | null;
  grade: string | null; dateEntree: string | null; dateSortie: string | null; photoUrl: string | null;
}

/** Statut déduit de la date de sortie ; le back ne gère ni e-mail ni axe pour un cadre (laissés vides). */
function toCadre(d: CadreAdminDto): Cadre {
  return {
    id: d.id, nom: d.nom ?? '', prenom: d.prenom ?? '', email: null, cin: d.cinMasque, photoUrl: d.photoUrl,
    grade: d.grade ?? '', etablissement: d.etablissement?.nom ?? '', axe: null,
    dateRecrutement: d.dateEntree ?? '', statut: d.dateSortie ? 'ARCHIVE' : 'ACTIF',
  };
}

const today = () => new Date().toISOString().slice(0, 10);

type MockModule = typeof import('../mocks/cadres.mock');

/** Cadres équivalents assistant. En développement, `environment.useMocks` utilise `src/app/mocks/cadres.mock.ts`. */
@Injectable({ providedIn: 'root' })
export class CadreService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/admin/cadres`;
  private readonly members = inject(MembersApi);
  private readonly real = environment.membersApi;

  /** CadreRequest : l'archivage pose la date de sortie (aujourd'hui) s'il n'y en a pas déjà une. */
  private request(i: CadreInput, current?: Cadre) {
    return this.members.etablissementId(i.etablissement).pipe(map(etablissementId => ({
      nom: i.nom, prenom: i.prenom, cin: cinToSend(i.cin), etablissementId, grade: i.grade,
      dateEntree: i.dateRecrutement || null,
      dateSortie: i.statut === 'ARCHIVE' ? (current?.statut === 'ARCHIVE' ? null : today()) : null,
    })));
  }

  /** GET /api/admin/cadres */
  list(): Observable<Cadre[]> {
    if (this.real) return this.http.get<CadreAdminDto[]>(this.api).pipe(map(l => l.map(toCadre)));
    return this.fromMock(m => m.mockCadres()) ?? this.http.get<Cadre[]>(this.api);
  }

  /** POST /api/admin/cadres */
  create(input: CadreInput): Observable<Cadre> {
    if (this.real) {
      return this.request(input).pipe(switchMap(body => this.http.post<CadreAdminDto>(this.api, body)), map(toCadre));
    }
    return this.fromMock(m => m.mockCreateCadre(input)) ?? this.http.post<Cadre>(this.api, input);
  }

  /** PUT /api/admin/cadres/{id} */
  update(id: number, input: CadreInput): Observable<Cadre> {
    if (this.real) {
      return this.request(input).pipe(switchMap(body => this.http.put<CadreAdminDto>(`${this.api}/${id}`, body)), map(toCadre));
    }
    return this.fromMock(m => m.mockUpdateCadre(id, input)) ?? this.http.put<Cadre>(`${this.api}/${id}`, input);
  }

  /** DELETE /api/admin/cadres/{id} */
  remove(id: number): Observable<void> {
    if (this.real) return this.http.delete<void>(`${this.api}/${id}`);
    return this.fromMock(m => m.mockDeleteCadre(id)) ?? this.http.delete<void>(`${this.api}/${id}`);
  }

  /** POST /api/admin/cadres/{id}/photo (multipart `photo`) */
  uploadPhoto(id: number, photo: File): Observable<{ photoUrl: string }> {
    if (this.real) return endpointMissing('POST /api/admin/cadres/{id}/photo');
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
