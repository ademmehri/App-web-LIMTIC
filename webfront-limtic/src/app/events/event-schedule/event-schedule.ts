import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, afterNextRender, computed, inject, input,
  linkedSignal, signal, viewChildren,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { Icon } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { ScheduleDay, ScheduleSlot } from '../../models/event.model';
import { dayKey, dayMonth, slotTime, tunisInstant } from '../event-dates';

const TICK_MS = 60_000;

/** Programme : onglets par jour (s'il y en a plusieurs) et créneaux ; le créneau en cours est signalé. */
@Component({
  selector: 'app-event-schedule',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, AxisImage],
  templateUrl: './event-schedule.html',
  styleUrl: './event-schedule.css',
  host: { role: 'region', 'aria-labelledby': 'schedule-title' },
})
export class EventSchedule {
  readonly days = input.required<ScheduleDay[]>();
  readonly pdf = input<string | null>(null);
  readonly photos = input<{ url: string | null; alt: string }[]>([]);

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tab');
  protected readonly now = signal(new Date());
  protected readonly slotTime = slotTime;

  /** Onglet du jour courant si l'événement est en cours, sinon le premier. */
  protected readonly active = linkedSignal(() => {
    const today = dayKey(this.now());
    return Math.max(0, this.days().findIndex(d => d.date === today));
  });
  protected readonly current = computed(() => this.days()[this.active()]);
  protected readonly labels = computed(() => this.days().map((d, i) => ({ title: `Jour ${i + 1}`, date: dayMonth(d.date) })));

  constructor() {
    // L'heure n'avance que dans le navigateur (aucun minuteur côté serveur)
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const destroyRef = inject(DestroyRef);
      afterNextRender(() => {
        const id = setInterval(() => this.now.set(new Date()), TICK_MS);
        destroyRef.onDestroy(() => clearInterval(id));
      });
    }
  }

  protected isLive(day: ScheduleDay, s: ScheduleSlot): boolean {
    const t = this.now().getTime();
    return tunisInstant(day.date, s.debut).getTime() <= t && t < tunisInstant(day.date, s.fin).getTime();
  }

  protected onKeydown(event: KeyboardEvent, i: number): void {
    const last = this.days().length - 1;
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + last + 1) % (last + 1);
    this.active.set(target);
    this.tabButtons()[target]?.nativeElement.focus();
  }
}
