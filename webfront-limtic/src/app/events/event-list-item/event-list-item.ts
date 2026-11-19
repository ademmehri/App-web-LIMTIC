import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { LabEventSummary } from '../../models/event.model';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { STATUS_LABEL, TYPE_LABEL, dateRange, hours, isMultiDay, statusOf } from '../event-dates';

/** Un événement de la liste : titre, date et horaires, lieu, résumé, étiquettes, miniature. */
@Component({
  selector: 'app-event-list-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  template: `
    @let e = event();
    <article class="item" [class.item--thumb]="!!e.imageUrl">
      <div class="item__body">
        <div class="item__head">
          <h3 class="item__title"><a [routerLink]="['/evenements', e.slug]">{{ e.titre }}</a></h3>
          <span class="status" [class]="'status--' + status().toLowerCase()">{{ statusLabel[status()] }}</span>
        </div>
        <p class="item__when">
          <app-icon name="calendar" [size]="18" />
          <span class="item__date">{{ when() }}</span>
          @if (!multiDay()) { <span class="item__sep" aria-hidden="true">|</span><span>{{ hours() }}</span> }
        </p>
        @if (e.lieu) { <p class="item__where"><app-icon name="pin" [size]="16" />{{ e.lieu }}</p> }
        <p class="item__resume">{{ e.resume }}</p>
        <ul class="tags" aria-label="Catégories">
          <li class="tag">{{ typeLabel[e.type] }}</li>
          @if (e.axe) { <li class="tag">{{ e.axe.nom }}</li> }
        </ul>
      </div>
      @if (e.imageUrl) {
        <span class="item__thumb" aria-hidden="true">
          <app-axis-image [src]="e.imageUrl" alt="" sizes="10vw" />
        </span>
      }
    </article>
  `,
  styleUrl: './event-list-item.css',
})
export class EventListItem {
  readonly event = input.required<LabEventSummary>();
  readonly now = input.required<Date>();

  protected readonly typeLabel = TYPE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly status = computed(() => statusOf(this.event(), this.now()));
  protected readonly multiDay = computed(() => isMultiDay(this.event()));
  protected readonly when = computed(() => dateRange(this.event()));
  protected readonly hours = computed(() => hours(this.event()));
}
