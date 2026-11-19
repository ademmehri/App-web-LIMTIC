import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LabEventSummary } from '../../models/event.model';
import { STATUS_LABEL, TYPE_LABEL, dateBlock, statusOf } from '../event-dates';

/** Événement compact : bloc date, titre (2 lignes), type, lieu et statut. Accueil et « Autres événements ». */
@Component({
  selector: 'app-event-compact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @let e = event();
    <article class="ev" [class.ev--card]="variant() === 'card'">
      <span class="ev__date" aria-hidden="true"><strong>{{ block().day }}</strong>{{ block().month }}</span>
      <div class="ev__body">
        <p class="ev__meta">
          <span>{{ typeLabel[e.type] }}</span>
          <span class="ev__status" [class]="'ev__status--' + status().toLowerCase()">{{ statusLabel[status()] }}</span>
        </p>
        <h3 class="ev__title"><a [routerLink]="['/evenements', e.slug]">{{ e.titre }}</a></h3>
        @if (e.lieu) { <p class="ev__place">{{ e.lieu }}</p> }
      </div>
    </article>
  `,
  styleUrl: './event-compact.css',
})
export class EventCompact {
  readonly event = input.required<LabEventSummary>();
  readonly now = input.required<Date>();
  readonly variant = input<'row' | 'card'>('row');

  protected readonly typeLabel = TYPE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly block = computed(() => dateBlock(this.event().debut));
  protected readonly status = computed(() => statusOf(this.event(), this.now()));
}
