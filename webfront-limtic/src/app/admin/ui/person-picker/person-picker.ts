import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../avatar/avatar';

export interface PickOption {
  key: string;
  name: string;
  detail?: string;
  photo?: string | null;
  /** Fiche désignée : chercheur (par défaut) ou doctorant. */
  kind?: 'chercheur' | 'doctorant';
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
let seq = 0;

/** Choix de personnes dans une liste (combobox accessible), affichées en pastilles avec avatar. */
@Component({
  selector: 'app-person-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar],
  templateUrl: './person-picker.html',
  styleUrl: './person-picker.css',
})
export class PersonPicker {
  protected readonly id = `pp-${++seq}`;

  readonly inputId = input<string>('');
  readonly options = input.required<PickOption[]>();
  readonly selected = input.required<string[]>();
  readonly max = input(Infinity);
  readonly placeholder = input('Rechercher une personne…');
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);

  readonly selectedChange = output<string[]>();

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  protected readonly chosen = computed(() => {
    const byKey = new Map(this.options().map(o => [o.key, o]));
    return this.selected().map(k => byKey.get(k) ?? { key: k, name: k });
  });
  protected readonly full = computed(() => this.selected().length >= this.max());
  protected readonly matches = computed(() => {
    const q = norm(this.query().trim());
    const taken = new Set(this.selected());
    return this.options()
      .filter(o => !taken.has(o.key) && (!q || norm(`${o.name} ${o.detail ?? ''}`).includes(q)))
      .slice(0, 8);
  });
  protected readonly fieldId = computed(() => this.inputId() || `${this.id}-input`);

  protected onInput(value: string): void {
    this.query.set(value);
    this.open.set(true);
    this.active.set(0);
  }

  protected onKey(e: KeyboardEvent): void {
    const n = this.matches().length;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.open.set(true); if (n) this.active.update(i => (i + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) this.active.update(i => (i - 1 + n) % n); }
    else if (e.key === 'Enter' && this.open() && n) { e.preventDefault(); this.pick(this.matches()[this.active()]); }
    else if (e.key === 'Escape' && this.open()) { e.stopPropagation(); this.open.set(false); }
    else if (e.key === 'Backspace' && !this.query() && this.selected().length) this.remove(this.selected()[this.selected().length - 1]);
  }

  protected pick(o: PickOption): void {
    if (this.full()) return;
    this.selectedChange.emit([...this.selected(), o.key]);
    this.query.set('');
    this.active.set(0);
    if (this.selected().length + 1 >= this.max()) this.open.set(false);
  }

  protected remove(key: string): void {
    this.selectedChange.emit(this.selected().filter(k => k !== key));
  }

  protected blur(): void {
    setTimeout(() => this.open.set(false), 150);
  }
}
