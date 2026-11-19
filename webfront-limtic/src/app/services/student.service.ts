import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, from, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { ResearcherPublication } from '../models/researcher.model';
import {
  AdminStudent, DefenseInput, ImportReport, Student, StudentDocument, StudentInput, StudentProfile, StudentType,
} from '../models/student.model';

type MockModule = typeof import('../mocks/students.mock');

/**
 * Doctorants et mastériens : annuaire public et administration.
 * Les listes sont chargées en entier (effectif de quelques dizaines) puis
 * filtrées côté client, comme l'annuaire des chercheurs.
 * En développement, `environment.useMocks` utilise les données de `src/app/mocks/`.
 */
@Injectable({ providedIn: 'root' })
export class StudentService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = environment.apiUrl;

  /** GET /api/doctorants | /api/masteriens — fiches validées uniquement, sans données personnelles. */
  list(type: StudentType): Observable<Student[]> {
    return this.fromMock(m => m.mockList(type)) ?? this.http.get<Student[]>(`${this.api}/${type}`);
  }

  /** GET /api/{type}/{slug} — fiche complète avec encadrants et étapes. */
  profile(type: StudentType, slug: string): Observable<StudentProfile> {
    return this.fromMock(m => m.mockProfile(type, slug))
      ?? this.http.get<StudentProfile>(`${this.api}/${type}/${encodeURIComponent(slug)}`);
  }

  /** GET /api/{type}/{slug}/publications */
  publications(type: StudentType, slug: string): Observable<ResearcherPublication[]> {
    return this.fromMock(m => m.mockProfilePublications(type, slug))
      ?? this.http.get<ResearcherPublication[]>(`${this.api}/${type}/${encodeURIComponent(slug)}/publications`);
  }

  /** GET /api/{type}/{slug}/documents — documents publics uniquement. */
  documents(type: StudentType, slug: string): Observable<StudentDocument[]> {
    return (this.fromMock(m => m.mockDocuments(type, slug))
      ?? this.http.get<StudentDocument[]>(`${this.api}/${type}/${encodeURIComponent(slug)}/documents`))
      // défense en profondeur : un document non public n'est jamais affiché
      .pipe(map(list => list.filter(d => d.public)));
  }

  /** GET /api/{type}?axe=&exclure=&limite= — autres étudiants en cours du même axe. */
  peers(type: StudentType, axe: string, exclude: string, limit = 3): Observable<Student[]> {
    return this.fromMock(m => m.mockPeers(type, axe, exclude, limit))
      ?? this.http.get<Student[]>(`${this.api}/${type}`, { params: { axe, exclure: exclude, limite: limit } });
  }

  // ── Administration ─────────────────────────────────────────────────
  /** GET /api/admin/{type} — toutes les fiches non archivées, avec CIN et statut de validation. */
  adminList(type: StudentType): Observable<AdminStudent[]> {
    return this.fromMock(m => m.mockAdminList(type)) ?? this.http.get<AdminStudent[]>(`${this.api}/admin/${type}`);
  }

  /** POST /api/admin/{type} */
  create(type: StudentType, input: StudentInput): Observable<AdminStudent> {
    return this.fromMock(m => m.mockCreate(type, input))
      ?? this.http.post<AdminStudent>(`${this.api}/admin/${type}`, input);
  }

  /** PUT /api/admin/{type}/{id} */
  update(type: StudentType, id: number, input: StudentInput): Observable<AdminStudent> {
    return this.fromMock(m => m.mockUpdate(type, id, input))
      ?? this.http.put<AdminStudent>(`${this.api}/admin/${type}/${id}`, input);
  }

  /** PATCH /api/admin/{type}/{id}/soutenance — ajoute aussi la soutenance au rapport d'activité. */
  defend(type: StudentType, id: number, input: DefenseInput): Observable<AdminStudent> {
    return this.fromMock(m => m.mockDefend(type, id, input))
      ?? this.http.patch<AdminStudent>(`${this.api}/admin/${type}/${id}/soutenance`, input);
  }

  /** DELETE /api/admin/{type}/{id} — archivage (la fiche n'est pas supprimée). */
  archive(type: StudentType, id: number): Observable<void> {
    return this.fromMock(m => m.mockArchive(type, id))
      ?? this.http.delete<void>(`${this.api}/admin/${type}/${id}`);
  }

  /** POST /api/admin/{type}/import — multipart, champ `fichier` (CSV UTF-8, séparateur « ; »). */
  import(type: StudentType, file: File): Observable<ImportReport> {
    if (environment.useMocks) {
      const done = this.pending.add();
      return from(Promise.all([import('../mocks/students.mock'), file.text()])).pipe(
        map(([m, text]) => m.mockImport(text)),
        finalize(done),
      );
    }
    const form = new FormData();
    form.append('fichier', file);
    return this.http.post<ImportReport>(`${this.api}/admin/${type}/import`, form);
  }

  /** POST /api/admin/{type}/{id}/photo (multipart `photo`). */
  uploadPhoto(type: StudentType, id: number, photo: File): Observable<{ photoUrl: string }> {
    const mock = this.fromMock(() => ({ photoUrl: URL.createObjectURL(photo) }));
    if (mock) return mock;
    const form = new FormData();
    form.append('photo', photo);
    return this.http.post<{ photoUrl: string }>(`${this.api}/admin/${type}/${id}/photo`, form);
  }

  /** GET /api/admin/{type}/export — CSV UTF-8. */
  export(type: StudentType): Observable<Blob> {
    return this.fromMock(m => m.mockExport(type))
      ?? this.http.get(`${this.api}/admin/${type}/export`, { responseType: 'blob' });
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/students.mock')).pipe(
      map(pick),
      delay(this.isServer ? 0 : 300),
      finalize(done),
    );
  }
}
