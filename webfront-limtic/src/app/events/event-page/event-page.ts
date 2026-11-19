import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { Icon } from '../../shared/icon/icon';
import { LocationMap } from '../../shared/location-map/location-map';
import { EventService } from '../../services/event.service';
import { LabEvent, LabEventSummary } from '../../models/event.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { sanitizeRichText } from '../../director/rich-text';
import { EventHero } from '../event-hero/event-hero';
import { EventSpeakers } from '../event-speakers/event-speakers';
import { EventSchedule } from '../event-schedule/event-schedule';
import { EventGallery } from '../event-gallery/event-gallery';
import { EventCompact } from '../event-compact/event-compact';
import { TYPE_LABEL, dateRange, hours, isMultiDay, statusOf } from '../event-dates';

/** Page d'un événement (/evenements/:slug). */
@Component({
  selector: 'app-event-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, FooterComponent, Icon, LocationMap, EventHero, EventSpeakers, EventSchedule, EventGallery, EventCompact,
  ],
  templateUrl: './event-page.html',
  styleUrl: './event-page.css',
})
export class EventPage {
  private readonly service = inject(EventService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  protected readonly now = new Date();
  protected readonly typeLabel = TYPE_LABEL;

  private readonly slug = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map(p => p.get('slug') ?? ''), distinctUntilChanged()),
    { initialValue: '' },
  );
  protected readonly state = toSignal(
    toObservable(this.slug).pipe(switchMap(s => this.service.get(s).pipe(tap(e => this.setSeo(e)), toLoadable()))),
    { initialValue: LOADING as Loadable<LabEvent> },
  );
  protected readonly related = toSignal(
    toObservable(this.slug).pipe(switchMap(s => this.service.related(s).pipe(catchError(() => of([] as LabEventSummary[]))))),
    { initialValue: [] as LabEventSummary[] },
  );

  protected readonly event = computed(() => dataOr(this.state(), null as LabEvent | null));
  protected readonly notFound = computed(() => {
    const s = this.state();
    return s.status === 'error' && s.notFound;
  });
  protected readonly html = computed(() => sanitizeRichText(this.event()?.description));
  protected readonly isPast = computed(() => {
    const e = this.event();
    return !!e && statusOf(e, this.now) === 'PASSE';
  });
  protected readonly when = computed(() => {
    const e = this.event();
    return e ? dateRange(e) : '';
  });
  protected readonly hoursLabel = computed(() => {
    const e = this.event();
    return e && !isMultiDay(e) ? hours(e) : null;
  });
  protected readonly schedulePhotos = computed(() => {
    const e = this.event();
    const g = e?.galerie ?? [];
    return [{ url: g[0]?.url ?? e?.imageUrl ?? null, alt: '' }, { url: g[1]?.url ?? null, alt: '' }];
  });

  private setSeo(e: LabEvent): void {
    this.title.setTitle(`${e.titre} — Événements du LIMTIC`);
    const text = `${TYPE_LABEL[e.type]}, ${dateRange(e).toLowerCase()}${e.lieu ? `, ${e.lieu}` : ''}. ${e.resume}`;
    this.meta.updateTag({ name: 'description', content: text.length > 158 ? text.slice(0, 155).replace(/\s+\S*$/, '') + '…' : text });
  }
}
