import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, catchError, delay, finalize, forkJoin, from, map, of, switchMap, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { ResearcherPublication } from '../models/researcher.model';
import {
  AdminStudent, DefenseInput, Student, StudentDocument, StudentInput, StudentProfile, StudentType,
  ValidationStatus,
} from '../models/student.model';
import { ResponseStatus, endpointMissing, idFromSlug, notFound } from './api/api-helpers';
import { MembersApi } from './api/members-api.service';
import { cinToSend } from './member-cin.service';
import { toResearcherPublication } from './api/publications.api';
import { FormWorkflowService } from './form-workflow.service';
import {
  DoctorantAdminDto, FormulaireResumeDto, MasterienAdminDto, toAdminDoctorant, toAdminMasterien,
  toDoctorant, toDoctorantProfile, toMasterien, toMasterienProfile, toValidation,
} from './api/members.api';

type MockModule = typeof import('../mocks/students.mock');

/**
 * Doctorants et mastériens : annuaire public et administration.
 * - `environment.membersApi` : API de la partie Iheb (`/api/public/{doctorants,masteriens}`,
 *   `/api/admin/{doctorants,masteriens}`, `/api/forms/resume`, `/api/admin/csv/{type}/export`),
 *   adaptée par `members.api.ts`. Slug des fiches : `{nom-prenom}-{id}`.
 * - sinon, en développement, `environment.useMocks` utilise les données de `src/app/mocks/`.
 * Les listes sont chargées en entier (effectif de quelques dizaines) puis filtrées côté client.
 */
@Injectable({ providedIn: 'root' })
export class StudentService {
  private readonly http = inject(HttpClient);
  private readonly workflow = inject(FormWorkflowService);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = environment.apiUrl;
  private readonly members = inject(MembersApi);
  private readonly status = inject(ResponseStatus);
  private readonly real = environment.membersApi;

  /** GET /api/public/{doctorants|masteriens} (les abandons ne sont pas affichés). */
  list(type: StudentType): Observable<Student[]> {
    if (this.real) {
      return type === 'doctorants'
        ? this.members.doctorants().pipe(map(l => l.filter(d => d.statut !== 'ABANDON').map(d => toDoctorant(d))))
        : this.members.masteriens().pipe(map(l => l.map(m => toMasterien(m))));
    }
    return this.fromMock(m => m.mockList(type)) ?? this.http.get<Student[]>(`${this.api}/${type}`);
  }

  /** Fiche publique : il n'y a pas d'endpoint par identifiant, la fiche est prise dans la liste. */
  profile(type: StudentType, slug: string): Observable<StudentProfile> {
    if (this.real) {
      const id = idFromSlug(slug);
      if (id == null) return notFound<StudentProfile>().pipe(this.status.markNotFound());
      const found$: Observable<StudentProfile | null> = type === 'doctorants'
        ? this.members.doctorants().pipe(map(l => {
            const d = l.find(x => x.id === id && x.statut !== 'ABANDON');
            return d ? toDoctorantProfile(d) : null;
          }))
        : this.members.masteriens().pipe(map(l => {
            const m = l.find(x => x.id === id);
            return m ? toMasterienProfile(m) : null;
          }));
      return found$.pipe(
        switchMap(p => (p ? of(p) : notFound<StudentProfile>())),
        this.status.markNotFound(),
      );
    }
    return this.fromMock(m => m.mockProfile(type, slug))
      ?? this.http.get<StudentProfile>(`${this.api}/${type}/${encodeURIComponent(slug)}`);
  }

  /** Publications d'un doctorant : GET /api/public/doctorants/{id}/publications (aucune pour un mastérien). */
  publications(type: StudentType, slug: string): Observable<ResearcherPublication[]> {
    if (this.real) {
      const id = idFromSlug(slug);
      if (id == null || type !== 'doctorants') return of([]);
      return this.members.publications('doctorants', id).pipe(map(l => l.map(toResearcherPublication)));
    }
    return this.fromMock(m => m.mockProfilePublications(type, slug))
      ?? this.http.get<ResearcherPublication[]>(`${this.api}/${type}/${encodeURIComponent(slug)}/publications`);
  }

  /** Documents publics d'un étudiant : aucun endpoint (les documents de Brahim ne sont pas rattachés aux fiches). */
  documents(type: StudentType, slug: string): Observable<StudentDocument[]> {
    if (this.real) return endpointMissing(`GET /api/public/${type}/{id}/documents`);
    return (this.fromMock(m => m.mockDocuments(type, slug))
      ?? this.http.get<StudentDocument[]>(`${this.api}/${type}/${encodeURIComponent(slug)}/documents`))
      // défense en profondeur : un document non public n'est jamais affiché
      .pipe(map(list => list.filter(d => d.public)));
  }

  /** Autres étudiants en cours du même axe (filtrés dans la liste publique). */
  peers(type: StudentType, axe: string, exclude: string, limit = 3): Observable<Student[]> {
    if (this.real) {
      return this.list(type).pipe(map(l => l
        .filter(s => s.axe?.slug === axe && s.slug !== exclude && s.statut === 'EN_COURS')
        .slice(0, limit)));
    }
    return this.fromMock(m => m.mockPeers(type, axe, exclude, limit))
      ?? this.http.get<Student[]>(`${this.api}/${type}`, { params: { axe, exclure: exclude, limite: limit } });
  }

  // ── Administration ─────────────────────────────────────────────────
  /** GET /api/admin/{type} + statut de validation (GET /api/forms/resume?categorie={type}). */
  adminList(type: StudentType): Observable<AdminStudent[]> {
    if (this.real) {
      const validations$ = this.http.get<FormulaireResumeDto[]>(`${this.api}/forms/resume`, { params: { categorie: type } })
        .pipe(catchError(() => of([] as FormulaireResumeDto[])));
      const list$ = this.http.get<(DoctorantAdminDto | MasterienAdminDto)[]>(`${this.api}/admin/${type}`);
      return forkJoin([list$, validations$]).pipe(map(([list, forms]) => {
        const byId = new Map(forms.map(f => [f.id, f.statutValidation]));
        return list.map(d => this.toAdmin(type, d, toValidation(byId.get(d.id))));
      }));
    }
    return this.fromMock(m => m.mockAdminList(type)) ?? this.http.get<AdminStudent[]>(`${this.api}/admin/${type}`);
  }

  /** POST /api/admin/{type} */
  create(type: StudentType, input: StudentInput): Observable<AdminStudent> {
    if (this.real) {
      return this.request(type, input, true).pipe(
        switchMap(body => this.http.post<DoctorantAdminDto | MasterienAdminDto>(`${this.api}/admin/${type}`, body)),
        map(d => this.toAdmin(type, d, 'BROUILLON')),
        tap(() => this.members.invalidate()),
      );
    }
    return this.fromMock(m => m.mockCreate(type, input))
      ?? this.http.post<AdminStudent>(`${this.api}/admin/${type}`, input);
  }

  /** PUT /api/admin/{type}/{id} */
  update(type: StudentType, id: number, input: StudentInput): Observable<AdminStudent> {
    if (this.real) {
      return this.request(type, input, false).pipe(
        switchMap(body => this.http.put<DoctorantAdminDto | MasterienAdminDto>(`${this.api}/admin/${type}/${id}`, body)),
        // Statut de validation : circuit du back (seules les fiches validées sont publiques).
        switchMap(d => this.workflow.apply(type, id, input.validation).pipe(map(() => d))),
        map(d => this.toAdmin(type, d, input.validation)),
        tap(() => this.members.invalidate()),
      );
    }
    return this.fromMock(m => m.mockUpdate(type, id, input))
      ?? this.http.put<AdminStudent>(`${this.api}/admin/${type}/${id}`, input);
  }

  /** Soutenance : PUT partiel (statut SOUTENU / DIPLOME, date, mention) ; les autres champs sont conservés. */
  defend(type: StudentType, id: number, input: DefenseInput): Observable<AdminStudent> {
    if (this.real) {
      const body = { statut: type === 'doctorants' ? 'SOUTENU' : 'DIPLOME', dateSoutenance: input.dateSoutenance, mention: input.mention };
      return this.http.put<DoctorantAdminDto | MasterienAdminDto>(`${this.api}/admin/${type}/${id}`, body).pipe(
        map(d => this.toAdmin(type, d, 'SOUMIS')),
        tap(() => this.members.invalidate()),
      );
    }
    return this.fromMock(m => m.mockDefend(type, id, input))
      ?? this.http.patch<AdminStudent>(`${this.api}/admin/${type}/${id}/soutenance`, input);
  }

  /** DELETE /api/admin/{type}/{id} — attention : le back supprime la fiche (pas d'archivage). */
  archive(type: StudentType, id: number): Observable<void> {
    if (this.real) {
      return this.http.delete<void>(`${this.api}/admin/${type}/${id}`).pipe(tap(() => this.members.invalidate()));
    }
    return this.fromMock(m => m.mockArchive(type, id))
      ?? this.http.delete<void>(`${this.api}/admin/${type}/${id}`);
  }

  /** POST /api/admin/{doctorants|masteriens}/{id}/photo (multipart `photo`, BUG-15). */
  uploadPhoto(type: StudentType, id: number, photo: File): Observable<{ photoUrl: string }> {
    if (this.real) {
      const form = new FormData();
      form.append('photo', photo);
      return this.http.post<{ photoUrl: string }>(`${this.api}/admin/${type}/${id}/photo`, form).pipe(tap(() => this.members.invalidate()));
    }
    const mock = this.fromMock(() => ({ photoUrl: URL.createObjectURL(photo) }));
    if (mock) return mock;
    const form = new FormData();
    form.append('photo', photo);
    return this.http.post<{ photoUrl: string }>(`${this.api}/admin/${type}/${id}/photo`, form);
  }

  /** GET /api/admin/csv/{type}/export — CSV UTF-8. */
  export(type: StudentType): Observable<Blob> {
    if (this.real) return this.http.get(`${this.api}/admin/csv/${type}/export`, { responseType: 'blob' });
    return this.fromMock(m => m.mockExport(type))
      ?? this.http.get(`${this.api}/admin/${type}/export`, { responseType: 'blob' });
  }

  // ── Adaptation des saisies ─────────────────────────────────────────
  private toAdmin(type: StudentType, d: DoctorantAdminDto | MasterienAdminDto, validation: ValidationStatus): AdminStudent {
    return type === 'doctorants'
      ? toAdminDoctorant(d as DoctorantAdminDto, validation)
      : toAdminMasterien(d as MasterienAdminDto, validation);
  }

  /**
   * Formulaire du front → DoctorantRequest / MasterienRequest. Encadrants et axe sont des slugs
   * `…-{id}` ; l'établissement (texte) est retrouvé par son nom dans /api/admin/etablissements.
   */
  private request(type: StudentType, i: StudentInput, creation: boolean): Observable<Record<string, unknown>> {
    const ids = (slugs: string[]) => slugs.map(idFromSlug).filter((x): x is number => x != null);
    const supervisors = [...ids(i.encadrants), ...ids(i.coEncadrants)];
    const now = new Date();
    const academic = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const premiere = i.anneeThese ? academic - i.anneeThese + 1 : null;
    return this.members.etablissementId(i.etablissement).pipe(map(etablissementId => {
      const common = {
        nom: i.nom, prenom: i.prenom, cin: cinToSend(i.cin), etablissementId,
        axeId: i.axe ? idFromSlug(i.axe) : null,
        anneePremiereInscription: premiere,
        statut: creation ? 'EN_COURS' : null,
      };
      return type === 'doctorants'
        ? { ...common, sujetThese: i.sujet, directeurIds: supervisors, dateInscription: i.dateInscription || null }
        : { ...common, sujetMemoire: i.sujet, encadrantIds: supervisors, promotion: i.promotion };
    }));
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
