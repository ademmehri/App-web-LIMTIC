import { HttpClient, HttpEvent, HttpEventType, HttpResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, catchError, concat, defer, delay, finalize, forkJoin, from, map, of, shareReplay, switchMap, take, timer } from 'rxjs';

import { environment } from '../../environments/environment';
import { AxisGalleryItem } from '../models/axis.model';
import { CalendarMonth, EventPage, EventProposal, EventQuery, LabEvent, LabEventSummary } from '../models/event.model';
import { ResponseStatus, endpointMissing, idFromSlug, notFound } from './api/api-helpers';
import { EventResponseDto, calendarOf, filterEvents, toEventDto, toEventSummary, toLabEvent } from './api/events.api';

type MockModule = typeof import('../mocks/events.mock');
type AdminMockModule = typeof import('../mocks/admin.mock');

export type ProposalDecision = 'VALIDEE' | 'REJETEE' | 'EN_ATTENTE';

/** Photo de GET /api/moderateur/gallery (`?evenement=` : photos d'un événement, BUG-22). */
interface GalleryPhotoDto { id: number; caption: string | null; displayOrder: number | null; imageUrl: string; evenementId: number | null }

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
  private readonly galleryApi = `${environment.apiUrl}/moderateur/gallery`;
  /** Adresse du back (les images sont servies sous /api/…). */
  private readonly origin = environment.apiUrl.replace(/\/api\/?$/, '');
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
          return e ? this.withGallery(toLabEvent(e, environment.apiUrl)) : notFound<LabEvent>();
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

  /** Photos de l'événement (BUG-22), dans l'ordre d'affichage ; sans galerie si la liste ne répond pas. */
  withGallery(e: LabEvent): Observable<LabEvent> {
    if (!this.real || !e.id) return of(e);
    return this.http.get<GalleryPhotoDto[]>(this.galleryApi, { params: { evenement: e.id } }).pipe(
      map(list => ({ ...e, galerie: list.map((g, i): AxisGalleryItem => ({
        id: g.id, url: `${this.origin}${g.imageUrl}`, alt: g.caption || e.titre, titre: g.caption || e.titre,
        annee: Number(e.debut?.slice(0, 4)) || null, legende: g.caption || null, ordre: i + 1,
      })) })),
      catchError(() => of(e)),
    );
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
    if (this.real) return this.saveReal(event, files.pdf, files.gallery, files.image);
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
      // JSON, programme PDF, galerie puis couverture : pas de progression d'envoi par fichier (pièces jointes non gérées)
      return this.saveReal(event, files.pdf, files.gallery, files.image).pipe(map(body => new HttpResponse({ body, status: 200 }) as HttpEvent<LabEvent>));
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

  /**
   * POST/PUT /api/moderateur/events (JSON), POST /{id}/program s'il y a un fichier, puis la galerie de l'événement
   * (BUG-22) : photos retirées supprimées, légende et ordre des autres enregistrés, nouvelles photos envoyées.
   * La couverture est une photo de la galerie : si c'est une nouvelle photo (`cover`, l'un des fichiers de `gallery`),
   * son adresse n'est connue qu'après l'envoi, et l'événement est enregistré une seconde fois avec elle.
   */
  private saveReal(event: LabEvent, pdf: File | null, gallery: File[] = [], cover: File | null = null): Observable<LabEvent> {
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
        switchMap(saved => this.syncGallery(saved.id, event, gallery).pipe(switchMap(uploaded => {
          const photo = cover ? uploaded[gallery.indexOf(cover)] : undefined;
          if (!photo) return of(saved);
          return this.http.put<EventResponseDto>(`${this.back}/${saved.id}`, { ...body, imageUrl: photo.imageUrl, imageAlt: event.imageAlt || null });
        }))),
        switchMap(saved => { this.invalidate(); return this.withGallery(toLabEvent(saved, environment.apiUrl)); }),
      );
    });
  }

  /** Synchronise la galerie et renvoie les photos ajoutées, dans l'ordre des fichiers. */
  private syncGallery(eventId: number, event: LabEvent, files: File[]): Observable<GalleryPhotoDto[]> {
    const kept = event.galerie.filter(g => g.id > 0);
    const added = event.galerie.filter(g => !g.id);
    const existing$ = event.id
      ? this.http.get<GalleryPhotoDto[]>(this.galleryApi, { params: { evenement: eventId } })
      : of([] as GalleryPhotoDto[]);
    return existing$.pipe(switchMap(existing => {
      const keptIds = new Set(kept.map(g => g.id));
      const calls: Observable<unknown>[] = [
        ...existing.filter(p => !keptIds.has(p.id)).map(p => this.http.delete(`${this.galleryApi}/${p.id}`)),
        ...kept.map(g => this.http.put(`${this.galleryApi}/${g.id}`, null, { params: { legende: g.legende ?? g.titre ?? '', ordre: g.ordre } })),
      ];
      const form = new FormData();
      files.forEach((f, i) => {
        form.append('fichiers', f);
        form.append('legendes', added[i]?.legende ?? added[i]?.titre ?? '');
        form.append('ordres', String(added[i]?.ordre ?? kept.length + i + 1));
      });
      form.append('evenementId', String(eventId));
      const upload$ = files.length ? this.http.post<GalleryPhotoDto[]>(`${this.galleryApi}/upload`, form) : of([] as GalleryPhotoDto[]);
      const before$: Observable<unknown> = calls.length ? forkJoin(calls) : of(null);
      return before$.pipe(switchMap(() => upload$));
    }));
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
