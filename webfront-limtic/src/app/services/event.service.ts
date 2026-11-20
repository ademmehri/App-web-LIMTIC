import { HttpClient, HttpEvent, HttpEventType, HttpResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, concat, delay, finalize, from, map, take, timer } from 'rxjs';

import { environment } from '../../environments/environment';
import { CalendarMonth, EventPage, EventProposal, EventQuery, LabEvent, LabEventSummary } from '../models/event.model';

type MockModule = typeof import('../mocks/events.mock');
type AdminMockModule = typeof import('../mocks/admin.mock');

export type ProposalDecision = 'VALIDEE' | 'REJETEE' | 'EN_ATTENTE';

/** Agenda du laboratoire. En développement, `environment.useMocks` utilise `src/app/mocks/`. */
@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/evenements`;

  /** Flux iCalendar des événements à venir (abonnement). */
  readonly feedUrl = environment.useMocks ? null : `${this.api}/agenda.ics`;

  /** GET /api/evenements?statut=&type=&axe=&q=&date=&page= */
  list(q: EventQuery): Observable<EventPage> {
    const params: Record<string, string> = { statut: q.statut, page: String(q.page) };
    if (q.type) params['type'] = q.type;
    if (q.axe) params['axe'] = q.axe;
    if (q.q.trim()) params['q'] = q.q.trim();
    if (q.date) params['date'] = q.date;
    return this.fromMock(m => m.mockEvents(q)) ?? this.http.get<EventPage>(this.api, { params });
  }

  /** GET /api/evenements/calendrier?mois=AAAA-MM */
  calendar(month: string): Observable<CalendarMonth> {
    return this.fromMock(m => m.mockCalendar(month))
      ?? this.http.get<CalendarMonth>(`${this.api}/calendrier`, { params: { mois: month } });
  }

  /** GET /api/evenements/{slug} */
  get(slug: string): Observable<LabEvent> {
    return this.fromMock(m => m.mockEvent(slug)) ?? this.http.get<LabEvent>(`${this.api}/${encodeURIComponent(slug)}`);
  }

  /** GET /api/evenements/{slug}/lies — même axe ou même type. */
  related(slug: string): Observable<LabEventSummary[]> {
    return this.fromMock(m => m.mockRelated(slug))
      ?? this.http.get<LabEventSummary[]>(`${this.api}/${encodeURIComponent(slug)}/lies`);
  }

  /** GET /api/evenements/a-la-une — prochains événements, complétés par les derniers passés (4 au plus). */
  featured(): Observable<LabEventSummary[]> {
    return this.fromMock(m => m.mockFeatured()) ?? this.http.get<LabEventSummary[]>(`${this.api}/a-la-une`);
  }

  // ── Administration ─────────────────────────────────────────────────
  /** GET /api/admin/evenements */
  adminList(): Observable<LabEvent[]> {
    return this.fromMock(m => m.mockAdminEvents()) ?? this.http.get<LabEvent[]>(`${environment.apiUrl}/admin/evenements`);
  }

  /**
   * POST (création) ou PUT /api/admin/evenements/{id} — multipart : `donnees` (JSON LabEvent sans statut),
   * `image`, `programmePdf` et `galerie[]` (fichiers facultatifs).
   */
  save(event: LabEvent, files: { image: File | null; pdf: File | null; gallery: File[] }): Observable<LabEvent> {
    const mock = this.fromMock(m => m.mockSaveEvent(event));
    if (mock) return mock;
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(event)], { type: 'application/json' }));
    if (files.image) form.append('image', files.image);
    if (files.pdf) form.append('programmePdf', files.pdf);
    for (const f of files.gallery) form.append('galerie', f);
    const url = `${environment.apiUrl}/admin/evenements`;
    return event.id ? this.http.put<LabEvent>(`${url}/${event.id}`, form) : this.http.post<LabEvent>(url, form);
  }

  /**
   * Comme `save`, avec les pièces jointes (`piecesJointes[]`) et les événements de progression
   * de l'envoi (barre et temps restant). Les données fictives simulent la progression.
   */
  saveWithProgress(event: LabEvent, files: { image: File | null; pdf: File | null; gallery: File[]; attachments: File[] }): Observable<HttpEvent<LabEvent>> {
    if (environment.useMocks) {
      const total = [files.image, files.pdf, ...files.gallery, ...files.attachments].reduce((n, f) => n + (f?.size ?? 0), 0);
      const steps = total ? 8 : 0;
      const progress$ = timer(0, 180).pipe(
        take(steps),
        map(i => ({ type: HttpEventType.UploadProgress, loaded: Math.round(((i + 1) / steps) * total), total }) as HttpEvent<LabEvent>),
      );
      const saved$ = from(import('../mocks/events.mock')).pipe(map(m => new HttpResponse({ body: m.mockSaveEvent(event), status: 200 })));
      return concat(progress$, saved$);
    }
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(event)], { type: 'application/json' }));
    if (files.image) form.append('image', files.image);
    if (files.pdf) form.append('programmePdf', files.pdf);
    for (const f of files.gallery) form.append('galerie', f);
    for (const f of files.attachments) form.append('piecesJointes', f);
    const url = `${environment.apiUrl}/admin/evenements`;
    return this.http.request<LabEvent>(event.id ? 'PUT' : 'POST', event.id ? `${url}/${event.id}` : url, { body: form, reportProgress: true, observe: 'events' });
  }

  /** DELETE /api/admin/evenements/{id} */
  remove(id: number): Observable<void> {
    return this.fromMock(m => m.mockDeleteEvent(id)) ?? this.http.delete<void>(`${environment.apiUrl}/admin/evenements/${id}`);
  }

  /** GET /api/admin/evenements/propositions — propositions des chercheurs en attente. */
  proposals(): Observable<EventProposal[]> {
    return this.fromAdminMock(m => m.mockProposals())
      ?? this.http.get<EventProposal[]>(`${environment.apiUrl}/admin/evenements/propositions`);
  }

  /** PATCH /api/admin/evenements/propositions/{id} { statut } — EN_ATTENTE annule une décision. */
  decideProposal(p: EventProposal, statut: ProposalDecision): Observable<void> {
    return this.fromAdminMock(m => (statut === 'EN_ATTENTE' ? m.mockRestoreProposal(p) : m.mockDecideProposal(p.id, statut === 'VALIDEE')))
      ?? this.http.patch<void>(`${environment.apiUrl}/admin/evenements/propositions/${p.id}`, { statut });
  }

  private fromAdminMock<T>(pick: (m: AdminMockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/admin.mock')).pipe(map(pick), delay(250));
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/events.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
