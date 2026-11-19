import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterRenderEffect, afterNextRender, computed, inject, input, output,
  signal,
} from '@angular/core';
import { Icon } from '../../shared/icon/icon';
import { addDays, keyToDate, longDay, monthLabel } from '../event-dates';

interface Cell {
  key: string;
  day: number;
  /** 0 = lundi */
  wd: number;
  inMonth: boolean;
  count: number;
  label: string;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const WEEKDAYS_FULL = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/**
 * Calendrier mensuel (semaine du lundi au dimanche). Grille ARIA avec
 * navigation au clavier : flèches, Début/Fin (semaine), Page préc./suiv. (mois).
 * Sur mobile, les jours du mois s'affichent en bande défilable.
 */
@Component({
  selector: 'app-events-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './events-calendar.html',
  styleUrl: './events-calendar.css',
})
export class EventsCalendar {
  /** « 2026-11 » */
  readonly month = input.required<string>();
  /** Nombre d'événements par jour (AAAA-MM-JJ). */
  readonly counts = input<Record<string, number>>({});
  readonly selected = input<string>('');
  readonly today = input.required<string>();
  readonly daySelect = output<string>();
  readonly monthChange = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly weekdays = WEEKDAYS;
  protected readonly weekdaysFull = WEEKDAYS_FULL;
  /** Jour qui porte le focus (tabindex 0). */
  protected readonly focusKey = signal('');

  protected readonly title = computed(() => monthLabel(this.month()));
  protected readonly weeks = computed<Cell[][]>(() => {
    const first = `${this.month()}-01`;
    const offset = (keyToDate(first).getUTCDay() + 6) % 7;
    let key = addDays(first, -offset);
    const weeks: Cell[][] = [];
    do {
      const week: Cell[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(this.cell(key));
        key = addDays(key, 1);
      }
      weeks.push(week);
    } while (key.startsWith(this.month()));
    return weeks;
  });
  protected readonly days = computed(() => this.weeks().flat().filter(c => c.inMonth));
  protected readonly activeKey = computed(() => {
    const f = this.focusKey();
    if (f.startsWith(this.month())) return f;
    const s = this.selected();
    if (s.startsWith(this.month())) return s;
    return this.today().startsWith(this.month()) ? this.today() : `${this.month()}-01`;
  });

  constructor() {
    // Bande mobile : amène le jour actif (aujourd'hui ou sélectionné) dans la zone visible, sans faire défiler la page
    afterRenderEffect(() => {
      const key = this.activeKey();
      const strip = this.host.nativeElement.querySelector<HTMLElement>('.strip');
      const day = strip?.querySelector<HTMLElement>(`[data-strip="${key}"]`);
      if (strip && day && strip.offsetParent) strip.scrollLeft = day.offsetLeft - strip.offsetLeft - 12;
    });
  }

  private cell(key: string): Cell {
    const count = this.counts()[key] ?? 0;
    const events = count ? `, ${count} événement${count > 1 ? 's' : ''}` : ', aucun événement';
    return { key, day: Number(key.slice(8)), wd: (keyToDate(key).getUTCDay() + 6) % 7, inMonth: key.startsWith(this.month()), count, label: longDay(key) + events };
  }

  protected shiftMonth(delta: number): void {
    const [y, m] = this.month().split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    this.monthChange.emit(d.toISOString().slice(0, 7));
  }

  protected pick(c: Cell): void {
    if (!c.inMonth) {
      this.monthChange.emit(c.key.slice(0, 7));
      return;
    }
    this.focusKey.set(c.key);
    this.daySelect.emit(c.key === this.selected() ? '' : c.key);
  }

  protected onKeydown(event: KeyboardEvent, c: Cell): void {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let target: string | null = null;
    if (event.key in moves) target = addDays(c.key, moves[event.key]);
    else if (event.key === 'Home') target = addDays(c.key, -((keyToDate(c.key).getUTCDay() + 6) % 7));
    else if (event.key === 'End') target = addDays(c.key, 6 - ((keyToDate(c.key).getUTCDay() + 6) % 7));
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const [y, m, d] = c.key.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1 + (event.key === 'PageUp' ? -1 : 1), 1));
      const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      target = `${next.toISOString().slice(0, 7)}-${String(Math.min(d, last)).padStart(2, '0')}`;
    }
    if (!target) return;
    event.preventDefault();
    this.focusKey.set(target);
    if (!target.startsWith(this.month())) this.monthChange.emit(target.slice(0, 7));
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-key="${target}"]`)?.focus(),
      { injector: this.injector });
  }
}
