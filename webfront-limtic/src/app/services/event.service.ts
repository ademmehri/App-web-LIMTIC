import { HttpClient, HttpEvent, HttpEventType, HttpResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, concat, defer, delay, finalize, from, map, of, shareReplay, switchMap, take, timer } from 'rxjs';

import { environment } from '../../environments/environment';
import { CalendarMonth, EventPage, EventProposal, EventQuery, LabEvent, LabEventSummary } from '../models/event.model';
import { ResponseStatus, endpointMissing, idFromSlug, notFound } from './api/api-helpers';
import { EventResponseDto, calendarOf, filterEvents, toEventDto, toEventSummary, toLabEvent } from './api/events.api';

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
  /** Événements de la partie Brahim : /api/moderateur/events (lecture publique, écriture MODERATEUR). */
  private readonly real = environment.eventsApi;
  private readonly back = `${environment.apiUrl}/moderateur/events`;
  private readonly status = inject(ResponseStatus);
  private all$: Observable<EventResponseDto[]> | null = null;

  /** Pas de flux iCalendar côté back : le bouton « S'abonner » est masqué. */
  readonly feedUrl = environment.useMocks || this.real ? null : `${this.api}/agenda.ics`;

  /** Liste complète (quelques dizaines d'événements), filtrée dans le navigateur. */
  private raw(): Observable<EventResponseDto[]> {
    this.all$ ??= this.http.get<EventResponseDto[]>(this.back).pipe(shareReplay({ bufferSize: 1, refCount: true }));
    return this.all$;
  }

  private all(): Observable<LabEventSummary[]> {
    return this.raw().pipe(map(l => l.map(toEventSummary)));
  }

  private invalidate(): void {
    this.all$ = null;
  }

  /** GET /api/evenements?statut=&type=&axe=&q=&date=&page= */
  list(q: EventQuery): Observable<EventPage> {
    const params: Record<string, string> = { statut: q.statut, page: String(q.page) };
    if (q.type) params['type'] = q.type;
    if (q.axe) params['axe'] = q.axe;
    if (q.q.trim()) params['q'] = q.q.trim();
    if (q.date) params['date'] = q.date;
    if (this.real) return this.all().pipe(map(l => filterEvents(l, q)));
    return this.fromMock(m => m.mockEvents(q)) ?? this.http.get<EventPage>(this.api, { params });
  }

  /** GET /api/evenements/calendrier?mois=AAAA-MM */
  calendar(month: string): Observable<CalendarMonth> {
    if (this.real) return this.all().pipe(map(l => calendarOf(l, month)));
    return this.fromMock(m => m.mockCalendar(month))
      ?? this.http.get<CalendarMonth>(`${this.api}/calendrier`, { params: { mois: month } });
  }

  /** GET /api/evenements/{slug} */
  /** GET /api/moderateur/events/{id} (id extrait du slug `{titre}-{id}`). */
  get(slug: string): Observable<LabEvent> {
    if (this.real) {
      // la fiche est prise dans la liste : GET /{id} répond 500 (et non 404) pour un identifiant inconnu
      const id = idFromSlug(slug);
      return this.raw().pipe(
        switchMap(l => {
          const e = id == null ? undefined : l.find(x => x.id === id);
          return e ? of(toLabEvent(e, environment.apiUrl)) : notFound<LabEvent>();
        }),
        this.status.markNotFound(),
      );
    }
    return this.fromMock(m => m.mockEvent(slug)) ?? this.http.get<LabEvent>(`${this.api}/${encodeURIComponent(slug)}`);
  }

  /** GET /api/evenements/{slug}/lies — même axe ou même type. */
  /** Événements liés : même type, à venir d'abord (calculé dans le navigateur). */
  related(slug: string): Observable<LabEventSummary[]> {
    if (this.real) {
      const id = idFromSlug(slug);
      return this.all().pipe(map(l => {
        const self = l.find(e => e.id === id);
        const now = new Date().toISOString();
        return l.filter(e => e.id !== id && (!self || e.type === self.type))
          .sort((a, b) => Number(b.fin >= now) - Number(a.fin >= now) || a.debut.localeCompare(b.debut))
          .slice(0, 3);
      }));
    }
    return this.fromMock(m => m.mockRelated(slug))
      ?? this.http.get<LabEventSummary[]>(`${this.api}/${encodeURIComponent(slug)}/lies`);
  }

  /** GET /api/evenements/a-la-une — prochains événements, complétés par les derniers passés (4 au plus). */
  /** À la une : les prochains événements (pas de mise à la une côté back). */
  featured(): Observable<LabEventSummary[]> {
    if (this.real) {
      const now = new Date().toISOString();
      return this.all().pipe(map(l => l.filter(e => (e.fin || e.debut) >= now).sort((a, b) => a.debut.localeCompare(b.debut)).slice(0, 3)));
    }
    return this.fromMock(m => m.mockFeatured()) ?? this.http.get<LabEventSummary[]>(`${this.api}/a-la-une`);
  }

  // ── Administration ─────────────────────────────────────────────────
  /** GET /api/admin/evenements */
  adminList(): Observable<LabEvent[]> {
    if (this.real) return this.http.get<EventResponseDto[]>(this.back).pipe(map(l => l.map(e => toLabEvent(e, environment.apiUrl))));
    return this.fromMock(m => m.mockAdminEvents()) ?? this.http.get<LabEvent[]>(`${environment.apiUrl}/admin/evenements`);
  }

  /**
   * POST (création) ou PUT /api/admin/evenements/{id} — multipart : `donnees` (JSON LabEvent sans statut),
   * `image`, `programmePdf` et `galerie[]` (fichiers facultatifs).
   */
  save(event: LabEvent, files: { image: File | null; pdf: File | null; gallery: File[] }): Observable<LabEvent> {
    if (this.real) return this.saveReal(event, files.pdf);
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
    if (this.real) {
      // JSON puis programme PDF : pas de progression d'envoi par fichier (image, galerie et pièces jointes non gérées)
      return this.saveReal(event, files.pdf).pipe(map(body => new HttpResponse({ body, status: 200 }) as HttpEvent<LabEvent>));
    }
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
    if (this.real) return defer(() => { this.invalidate(); return this.http.delete<void>(`${this.back}/${id}`); });
    return this.fromMock(m => m.mockDeleteEvent(id)) ?? this.http.delete<void>(`${environment.apiUrl}/admin/evenements/${id}`);
  }

  /** GET /api/admin/evenements/propositions — propositions des chercheurs en attente. */
  proposals(): Observable<EventProposal[]> {
    if (this.real) return endpointMissing('GET /api/admin/evenements/propositions');
    return this.fromAdminMock(m => m.mockProposals())
      ?? this.http.get<EventProposal[]>(`${environment.apiUrl}/admin/evenements/propositions`);
  }

  /** PATCH /api/admin/evenements/propositions/{id} { statut } — EN_ATTENTE annule une décision. */
  decideProposal(p: EventProposal, statut: ProposalDecision): Observable<void> {
    if (this.real) return endpointMissing('PATCH /api/admin/evenements/propositions/{id}');
    return this.fromAdminMock(m => (statut === 'EN_ATTENTE' ? m.mockRestoreProposal(p) : m.mockDecideProposal(p.id, statut === 'VALIDEE')))
      ?? this.http.patch<void>(`${environment.apiUrl}/admin/evenements/propositions/${p.id}`, { statut });
  }

  /** POST/PUT /api/moderateur/events (JSON) puis, s'il y a un fichier, POST /{id}/program. */
  private saveReal(event: LabEvent, pdf: File | null): Observable<LabEvent> {
    return defer(() => {
      const body = toEventDto(event);
      const save$ = event.id
        ? this.http.put<EventResponseDto>(`${this.back}/${event.id}`, body)
        : this.http.post<EventResponseDto>(this.back, body);
      return save$.pipe(
        switchMap(saved => {
          if (!pdf) return of(saved);
          const form = new FormData();
          form.append('file', pdf);
          return this.http.post<EventResponseDto>(`${this.back}/${saved.id}/program`, form);
        }),
        map(saved => { this.invalidate(); return toLabEvent(saved, environment.apiUrl); }),
      );
    });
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
