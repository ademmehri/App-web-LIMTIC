import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LabEventSummary } from '../../models/event.model';
import { EventListItem } from '../event-list-item/event-list-item';
import { dayKey, longDay } from '../event-dates';

/** Liste groupée par jour, avec intertitres de date et pagination « Afficher plus ». */
@Component({
  selector: 'app-events-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EventListItem],
  template: `
    @for (g of groups(); track g.key) {
      <section class="group" [attr.aria-labelledby]="'day-' + g.key">
        <h2 class="group__date" [id]="'day-' + g.key"><time [attr.datetime]="g.key">{{ g.label }}</time></h2>
        <ul class="group__list">
          @for (e of g.items; track e.id) { <li><app-event-list-item [event]="e" [now]="now()" /></li> }
        </ul>
      </section>
    }
    @if (remaining() > 0) {
      <div class="more">
        <button type="button" class="more__btn" [disabled]="loadingMore()" (click)="more.emit()">
          {{ loadingMore() ? 'Chargement…' : 'Afficher plus' }}
        </button>
        <p class="more__count">{{ items().length }} sur {{ total() }}</p>
      </div>
    }
  `,
  styleUrl: './events-list.css',
})
export class EventsList {
  readonly items = input.required<LabEventSummary[]>();
  readonly total = input(0);
  readonly now = input.required<Date>();
  readonly loadingMore = input(false);
  readonly more = output<void>();

  protected readonly remaining = computed(() => this.total() - this.items().length);
  /** L'ordre des groupes suit celui de l'API (croissant pour « à venir », décroissant pour « passés »). */
  protected readonly groups = computed(() => {
    const groups: { key: string; label: string; items: LabEventSummary[] }[] = [];
    for (const e of this.items()) {
      const key = dayKey(e.debut);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.items.push(e);
      else groups.push({ key, label: longDay(key), items: [e] });
    }
    return groups;
  });
}
