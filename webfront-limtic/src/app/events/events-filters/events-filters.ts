import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { FilterMenu, MenuOption } from '../../students/filter-menu/filter-menu';
import { EventPeriod, EventType } from '../../models/event.model';
import { TYPE_LABEL } from '../event-dates';
import { EVENT_TYPES, EventFilters, PERIODS } from '../event-filter-state';

const SEARCH_DEBOUNCE_MS = 250;

/** Période (contrôle segmenté), type, axe et recherche : filtrage instantané. */
@Component({
  selector: 'app-events-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FilterMenu],
  template: `
    @let f = filters();
    <div class="bar">
      <fieldset class="segmented">
        <legend class="visually-hidden">Période</legend>
        @for (p of periods; track p.value) {
          <label class="segmented__option">
            <input type="radio" name="event-period" [checked]="f.statut === p.value && !f.date" (change)="setPeriod(p.value)" />
            <span>{{ p.label }}</span>
          </label>
        }
      </fieldset>
      <div class="menus">
        <app-filter-menu label="Type" [value]="f.type" [options]="types" (selected)="changed.emit({ type: $any($event) })" />
        <app-filter-menu label="Axe" [value]="f.axe" [options]="axes()" (selected)="changed.emit({ axe: $event })" />
      </div>
      <form class="search" role="search" (submit)="$event.preventDefault(); emitQuery(query())">
        <label class="visually-hidden" for="event-search">Rechercher un événement</label>
        <app-icon class="search__icon" name="search" [size]="18" />
        <input #search id="event-search" type="search" autocomplete="off" placeholder="Mot-clé, lieu…"
               [value]="query()" (input)="onInput(search.value)" />
      </form>
    </div>
  `,
  styleUrl: './events-filters.css',
})
export class EventsFilters {
  readonly filters = input.required<EventFilters>();
  readonly axes = input<MenuOption[]>([]);
  readonly changed = output<Partial<EventFilters>>();

  protected readonly periods = PERIODS;
  protected readonly types: MenuOption[] = EVENT_TYPES.map((t: EventType) => ({ value: t, label: TYPE_LABEL[t] }));
  protected readonly query = signal('');
  private debounce: ReturnType<typeof setTimeout> | undefined;
  private lastEmitted: string | null = null;

  constructor() {
    effect(() => {
      const q = this.filters().q;
      if (q !== this.lastEmitted) this.query.set(q);
      this.lastEmitted = null;
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.debounce));
  }

  protected setPeriod(statut: EventPeriod): void {
    this.changed.emit({ statut, date: '' });
  }

  protected onInput(value: string): void {
    this.query.set(value);
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.emitQuery(value), SEARCH_DEBOUNCE_MS);
  }

  protected emitQuery(q: string): void {
    clearTimeout(this.debounce);
    if (q === this.filters().q) return;
    this.lastEmitted = q;
    this.changed.emit({ q });
  }
}
