import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, linkedSignal, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { Icon } from '../../shared/icon/icon';
import { EventService } from '../../services/event.service';
import { AxisService } from '../../services/axis.service';
import { BrowserActions } from '../../researchers/browser-actions';
import { MenuOption } from '../../students/filter-menu/filter-menu';
import { EventPage, LabEventSummary } from '../../models/event.model';
import { EventsFilters } from '../events-filters/events-filters';
import { EventsList } from '../events-list/events-list';
import { EventsCalendar } from '../events-calendar/events-calendar';
import { DEFAULT_FILTERS, EventFilters, parseEventFilters, toEventParams } from '../event-filter-state';
import { TYPE_LABEL, dateRange, dayKey, dayMonth, statusOf } from '../event-dates';
import { toIcs } from '../ics';

type ListState = { status: 'loading' } | { status: 'error' } | ({ status: 'ok' } & EventPage);

/** Agenda du laboratoire (/evenements). */
@Component({
  selector: 'app-events-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, FooterComponent, Icon, EventsFilters, EventsList, EventsCalendar],
  templateUrl: './events-page.html',
  styleUrl: './events-page.css',
})
export class EventsPage {
  private readonly service = inject(EventService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actions = inject(BrowserActions);
  private readonly doc = inject(DOCUMENT);

  protected readonly now = new Date();
  protected readonly today = dayKey(this.now);
  protected readonly feedUrl = this.service.feedUrl;
  protected readonly dateRange = dateRange;

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(parseEventFilters)), {
    initialValue: parseEventFilters(this.route.snapshot.queryParamMap),
  });

  protected readonly state = toSignal(
    toObservable(this.filters).pipe(
      switchMap(f => this.service.list({ ...f, page: 1 }).pipe(
        map(p => ({ status: 'ok', ...p }) as ListState),
        catchError(() => of({ status: 'error' } as ListState)),
        startWith({ status: 'loading' } as ListState),
      )),
    ),
    { initialValue: { status: 'loading' } as ListState },
  );
  /** Pages suivantes (« Afficher plus »), remises à zéro à chaque changement de filtre. */
  private readonly extra = linkedSignal({ source: this.filters, computation: () => [] as LabEventSummary[] });
  private readonly lastPage = linkedSignal({ source: this.filters, computation: () => 1 });
  protected readonly loadingMore = signal(false);

  protected readonly items = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? [...s.items, ...this.extra()] : [];
  });
  protected readonly total = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.total : 0;
  });

  // ── Calendrier ─────────────────────────────────────────────────────
  protected readonly month = linkedSignal({
    source: () => this.filters().date,
    computation: (date: string) => (date || this.today).slice(0, 7),
  });
  protected readonly counts = toSignal(
    toObservable(this.month).pipe(switchMap(m => this.service.calendar(m).pipe(
      map(c => Object.fromEntries(c.jours.map(j => [j.date, j.nombre])) as Record<string, number>),
      catchError(() => of({} as Record<string, number>)),
    ))),
    { initialValue: {} as Record<string, number> },
  );

  /** Prochain événement (carte sous le calendrier). */
  private readonly featured = toSignal(this.service.featured().pipe(catchError(() => of([] as LabEventSummary[]))), {
    initialValue: [] as LabEventSummary[],
  });
  protected readonly next = computed(() => this.featured().find(e => statusOf(e, this.now) !== 'PASSE') ?? null);
  protected readonly nextLive = computed(() => {
    const n = this.next();
    return !!n && statusOf(n, this.now) === 'EN_COURS';
  });

  // ── Filtres ────────────────────────────────────────────────────────
  protected readonly axes = toSignal(
    inject(AxisService).list().pipe(
      map(d => d.axes.map(a => ({ value: a.slug, label: a.nom }) as MenuOption)),
      catchError(() => of([] as MenuOption[])),
    ),
    { initialValue: [] as MenuOption[] },
  );

  protected readonly tags = computed(() => {
    const f = this.filters();
    const tags: { id: string; label: string; remove: Partial<EventFilters> }[] = [];
    if (f.date) tags.push({ id: 'date', label: dayMonth(f.date), remove: { date: '' } });
    if (f.type) tags.push({ id: 'type', label: TYPE_LABEL[f.type], remove: { type: '' } });
    if (f.axe) tags.push({ id: 'axe', label: this.axes().find(a => a.value === f.axe)?.label ?? f.axe, remove: { axe: '' } });
    if (f.q.trim()) tags.push({ id: 'q', label: `« ${f.q.trim()} »`, remove: { q: '' } });
    return tags;
  });

  protected readonly resultLabel = computed(() => {
    const n = this.total();
    return `${n} événement${n > 1 ? 's' : ''}`;
  });

  protected readonly emptyText = computed(() => {
    const f = this.filters();
    if (f.date || f.type || f.axe || f.q.trim()) return 'Aucun événement ne correspond à ces critères.';
    return f.statut === 'passes' ? 'Aucun événement passé n’est encore référencé.' : 'Aucun événement à venir pour le moment.';
  });

  constructor() {
    inject(Title).setTitle('Événements — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Agenda du LIMTIC : conférences, séminaires, journées scientifiques, ateliers et soutenances de thèse.',
    });
  }

  protected update(change: Partial<EventFilters>): void {
    const current = this.filters();
    const next = { ...current, ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toEventParams(next),
      replaceUrl: Object.keys(change).length === 1 && 'q' in change && !!current.q && !!next.q,
    });
  }

  protected reset(): void {
    this.update({ ...DEFAULT_FILTERS });
  }

  /** Un jour choisi dans le calendrier affiche tous les événements de ce jour. */
  protected pickDay(date: string): void {
    this.update(date ? { date, statut: 'tous' } : { date: '', statut: 'a-venir' });
  }

  protected showMore(): void {
    const page = this.lastPage() + 1;
    this.loadingMore.set(true);
    this.service.list({ ...this.filters(), page }).subscribe({
      next: p => {
        this.extra.update(l => [...l, ...p.items]);
        this.lastPage.set(page);
        this.loadingMore.set(false);
      },
      error: () => this.loadingMore.set(false),
    });
  }

  /** Abonnement : flux .ics du serveur, ou fichier des prochains événements en développement. */
  protected downloadAgenda(): void {
    const origin = this.doc.location?.origin ?? '';
    const upcoming = this.featured().filter(e => statusOf(e, this.now) !== 'PASSE');
    this.actions.download('agenda-limtic.ics', toIcs(upcoming, origin), 'text/calendar');
  }
}
