import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { BrowserActions } from '../../researchers/browser-actions';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { LabEvent } from '../../models/event.model';
import { STATUS_LABEL, TYPE_LABEL, countdown, dateRange, hours, isMultiDay, statusOf } from '../event-dates';
import { toIcs } from '../ics';

/** En-tête d'un événement : image, titre, dates, actions (inscription, agenda, partage). */
@Component({
  selector: 'app-event-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  templateUrl: './event-hero.html',
  styleUrl: './event-hero.css',
})
export class EventHero {
  readonly event = input.required<LabEvent>();
  readonly now = input.required<Date>();

  private readonly actions = inject(BrowserActions);
  private readonly doc = inject(DOCUMENT);

  protected readonly copied = signal(false);
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly status = computed(() => statusOf(this.event(), this.now()));
  protected readonly when = computed(() => {
    const e = this.event();
    return isMultiDay(e) ? dateRange(e) : `${dateRange(e)} · ${hours(e)}`;
  });
  protected readonly countdown = computed(() =>
    this.status() === 'A_VENIR' ? countdown(this.event().debut, this.now()) : null);
  protected readonly canRegister = computed(() => !!this.event().lienInscription && this.status() === 'A_VENIR');

  protected addToCalendar(): void {
    const e = this.event();
    this.actions.download(`${e.slug}.ics`, toIcs([e], this.doc.location?.origin ?? '', e.titre), 'text/calendar');
  }

  protected async share(): Promise<void> {
    if (await this.actions.copy(this.doc.location?.href ?? '')) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    }
  }
}
