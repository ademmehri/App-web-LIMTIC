import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal } from '@angular/core';

import { ScheduleDay, ScheduleSlot } from '../../../models/event.model';
import { Icon } from '../../../shared/icon/icon';

const DAY = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** Programme d'un événement : jours et créneaux réordonnables (glisser-déposer, boutons, Alt + flèches). */
@Component({
  selector: 'app-schedule-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './schedule-builder.html',
  styleUrl: './schedule-builder.css',
})
export class ScheduleBuilder {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly days = input.required<ScheduleDay[]>();
  /** Date proposée pour le premier jour (début de l'événement). */
  readonly firstDate = input('');
  /** Noms proposés pour le champ « Intervenant ». */
  readonly speakers = input<string[]>([]);
  readonly submitted = input(false);
  readonly daysChange = output<ScheduleDay[]>();

  protected readonly announce = signal('');
  protected readonly drag = signal<{ day: number; slot: number } | null>(null);

  protected dayLabel(date: string): string {
    if (!date) return 'Jour sans date';
    const s = DAY.format(new Date(`${date}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  protected slotInvalid(s: ScheduleSlot): boolean {
    return this.submitted() && (!s.titre.trim() || !s.debut || !s.fin || s.fin <= s.debut);
  }

  private emit(days: ScheduleDay[], message = ''): void {
    this.daysChange.emit(days);
    if (message) this.announce.set(message);
  }

  protected addDay(): void {
    const days = this.days();
    const last = days[days.length - 1]?.date;
    let date = this.firstDate();
    if (last) {
      const d = new Date(`${last}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10);
    }
    this.emit([...days, { date, creneaux: [] }], `Jour ${days.length + 1} ajouté.`);
  }

  protected updateDay(i: number, date: string): void {
    this.emit(this.days().map((d, j) => (j === i ? { ...d, date } : d)));
  }

  protected removeDay(i: number): void {
    this.emit(this.days().filter((_, j) => j !== i), `Jour ${i + 1} supprimé.`);
  }

  protected addSlot(day: number): void {
    const d = this.days()[day];
    const last = d.creneaux[d.creneaux.length - 1];
    const slot: ScheduleSlot = { debut: last?.fin ?? '09:00', fin: '', titre: '', description: null, intervenant: null };
    this.setSlots(day, [...d.creneaux, slot], 'Créneau ajouté.');
    queueMicrotask(() => {
      const inputs = this.host.nativeElement.querySelectorAll<HTMLInputElement>(`[data-day="${day}"] .slot__title`);
      inputs[inputs.length - 1]?.focus();
    });
  }

  protected updateSlot(day: number, i: number, patch: Partial<ScheduleSlot>): void {
    this.setSlots(day, this.days()[day].creneaux.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  }

  protected removeSlot(day: number, i: number): void {
    this.setSlots(day, this.days()[day].creneaux.filter((_, j) => j !== i), 'Créneau supprimé.');
  }

  protected move(day: number, i: number, delta: number, refocus = true): void {
    const list = [...this.days()[day].creneaux];
    const j = i + delta;
    if (j < 0 || j >= list.length) return;
    const [s] = list.splice(i, 1);
    list.splice(j, 0, s);
    this.setSlots(day, list, `« ${s.titre || 'Créneau'} » déplacé en position ${j + 1}.`);
    if (refocus) queueMicrotask(() => this.host.nativeElement.querySelectorAll<HTMLElement>(`[data-day="${day}"] .slot`)[j]?.focus());
  }

  /** Trie les créneaux du jour par heure de début. */
  protected sortDay(day: number): void {
    const list = [...this.days()[day].creneaux].sort((a, b) => a.debut.localeCompare(b.debut));
    this.setSlots(day, list, 'Créneaux triés par horaire.');
  }

  protected onKey(e: KeyboardEvent, day: number, i: number): void {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    this.move(day, i, e.key === 'ArrowUp' ? -1 : 1);
  }

  protected onDragStart(day: number, slot: number, e: DragEvent): void {
    this.drag.set({ day, slot });
    e.dataTransfer?.setData('text/plain', `${day}:${slot}`);
  }

  protected onDrop(day: number, slot: number, e: DragEvent): void {
    e.preventDefault();
    const from = this.drag();
    this.drag.set(null);
    if (!from || from.day !== day || from.slot === slot) return;
    this.move(day, from.slot, slot - from.slot, false);
  }

  private setSlots(day: number, creneaux: ScheduleSlot[], message = ''): void {
    this.emit(this.days().map((d, j) => (j === day ? { ...d, creneaux } : d)), message);
  }
}
