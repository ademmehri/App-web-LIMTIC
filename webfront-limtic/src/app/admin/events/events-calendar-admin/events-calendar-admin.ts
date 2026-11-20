import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

import { EventType, LabEvent } from '../../../models/event.model';
import { TYPE_LABEL, addDays, dayKey, keyToDate } from '../../../events/event-dates';
import { Icon } from '../../../shared/icon/icon';
import { TYPE_TONE, partsOf } from '../event-time';

const MONTH = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const LONG = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const WEEKDAYS_LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MAX_CHIPS = 2;

interface Day {
  key: string;
  num: number;
  inMonth: boolean;
  today: boolean;
  events: LabEvent[];
  label: string;
}

/** Calendrier mensuel d'administration (semaine commençant le lundi, navigation clavier). */
@Component({
  selector: 'app-events-calendar-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './events-calendar-admin.html',
  styleUrls: ['./events-calendar-admin.css', './events-calendar-chips.css'],
  host: { '(document:click)': 'onDocClick($event)' },
})
export class EventsCalendarAdmin {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly events = input.required<LabEvent[]>();
  /** « 2026-11 » */
  readonly month = input.required<string>();
  readonly hiddenTypes = input<ReadonlySet<EventType>>(new Set());

  readonly monthChange = output<string>();
  readonly createAt = output<string>();
  readonly open = output<LabEvent>();

  protected readonly weekdays = WEEKDAYS;
  protected readonly weekdaysLong = WEEKDAYS_LONG;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly tone = TYPE_TONE;
  protected readonly maxChips = MAX_CHIPS;
  protected readonly focused = signal<string>('');
  protected readonly expanded = signal<string | null>(null);
  private readonly today = dayKey(new Date());

  protected readonly title = computed(() => {
    const t = MONTH.format(keyToDate(`${this.month()}-01`));
    return t.charAt(0).toUpperCase() + t.slice(1);
  });

  protected readonly weeks = computed<Day[][]>(() => {
    const first = `${this.month()}-01`;
    const offset = (keyToDate(first).getUTCDay() + 6) % 7;
    const start = addDays(first, -offset);
    const hidden = this.hiddenTypes();
    const visible = this.events().filter(e => !hidden.has(e.type));
    const byDay = new Map<string, LabEvent[]>();
    for (const e of visible) {
      let k = dayKey(e.debut);
      const last = dayKey(e.fin || e.debut);
      for (let guard = 0; k <= last && guard < 31; guard++, k = addDays(k, 1)) {
        byDay.set(k, [...(byDay.get(k) ?? []), e]);
      }
    }
    const weeks: Day[][] = [];
    let k = start;
    for (let w = 0; w < 6; w++) {
      const row: Day[] = [];
      for (let d = 0; d < 7; d++, k = addDays(k, 1)) {
        const events = (byDay.get(k) ?? []).sort((a, b) => a.debut.localeCompare(b.debut));
        row.push({ key: k, num: Number(k.slice(8)), inMonth: k.startsWith(this.month()), today: k === this.today, events, label: LONG.format(keyToDate(k)) });
      }
      if (w >= 4 && !row.some(d => d.inMonth)) break;
      weeks.push(row);
    }
    return weeks;
  });

  protected readonly focusKey = computed(() => {
    const f = this.focused();
    if (f && f.startsWith(this.month())) return f;
    return this.today.startsWith(this.month()) ? this.today : `${this.month()}-01`;
  });

  protected time(e: LabEvent): string {
    return partsOf(e.debut).time.replace(':', 'h');
  }

  protected shift(months: number): void {
    const [y, m] = this.month().split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + months, 1));
    this.expanded.set(null);
    this.monthChange.emit(d.toISOString().slice(0, 7));
  }

  protected goToday(): void {
    this.focused.set(this.today);
    this.monthChange.emit(this.today.slice(0, 7));
  }

  protected onKey(e: KeyboardEvent, key: string): void {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let target: string | null = null;
    if (e.key in moves) target = addDays(key, moves[e.key]);
    else if (e.key === 'Home') target = addDays(key, -((keyToDate(key).getUTCDay() + 6) % 7));
    else if (e.key === 'End') target = addDays(key, 6 - ((keyToDate(key).getUTCDay() + 6) % 7));
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const [y, m, d] = key.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1 + (e.key === 'PageUp' ? -1 : 1), 1));
      const max = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
      target = `${dt.toISOString().slice(0, 8)}${String(Math.min(d, max)).padStart(2, '0')}`;
    }
    if (!target) return;
    e.preventDefault();
    this.focused.set(target);
    if (!target.startsWith(this.month())) this.monthChange.emit(target.slice(0, 7));
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus());
  }

  protected toggleMore(key: string): void {
    this.expanded.set(this.expanded() === key ? null : key);
  }

  protected onDocClick(e: MouseEvent): void {
    if (this.expanded() && !(e.target as HTMLElement).closest('.more, .day__all')) this.expanded.set(null);
  }
}
