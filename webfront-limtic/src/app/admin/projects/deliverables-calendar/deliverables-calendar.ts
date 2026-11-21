import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';

import { DELIVERABLE_LABEL, isOverdue } from '../../../projects/project-utils';
import { Icon } from '../../../shared/icon/icon';
import { DeliverableRow } from '../project-admin-labels';

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const LONG_DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const WEEKDAYS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Échéances des livrables sur un mois (lundi en premier). Le mois de la prochaine échéance s'ouvre par défaut. */
@Component({
  selector: 'app-deliverables-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './deliverables-calendar.html',
  styleUrl: './deliverables-calendar.css',
})
export class DeliverablesCalendar {
  readonly items = input.required<DeliverableRow[]>();
  readonly now = input.required<Date>();
  readonly open = output<DeliverableRow>();

  protected readonly weekdays = WEEKDAYS;
  protected readonly label = DELIVERABLE_LABEL;

  protected readonly month = linkedSignal(() => {
    const today = key(this.now());
    const next = this.items().map(d => d.echeance).filter((x): x is string => !!x && x >= today).sort()[0];
    return (next ?? today).slice(0, 7);
  });
  protected readonly title = computed(() => MONTH.format(new Date(`${this.month()}-01T00:00:00`)));
  protected readonly todayKey = computed(() => key(this.now()));

  protected readonly days = computed(() => {
    const [y, m] = this.month().split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(y, m, 0).getDate();
    const byDay = new Map<string, DeliverableRow[]>();
    for (const d of this.items()) if (d.echeance) byDay.set(d.echeance, [...(byDay.get(d.echeance) ?? []), d]);
    const cells: { key: string; day: number | null; label: string; items: DeliverableRow[] }[] = [];
    for (let i = 0; i < offset; i++) cells.push({ key: `e${i}`, day: null, label: '', items: [] });
    for (let n = 1; n <= count; n++) {
      const date = new Date(y, m - 1, n);
      const k = key(date);
      cells.push({ key: k, day: n, label: LONG_DAY.format(date), items: byDay.get(k) ?? [] });
    }
    return cells;
  });
  protected readonly monthCount = computed(() => this.days().reduce((n, c) => n + c.items.length, 0));

  protected shift(delta: number): void {
    const [y, m] = this.month().split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    this.month.set(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }

  protected late(d: DeliverableRow): boolean {
    return isOverdue(d, this.now());
  }
}
