import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';

export type PeriodPreset = '24h' | '7j' | '30j' | 'annee' | 'tout' | 'perso';

export interface PeriodValue {
  preset: PeriodPreset;
  /** AAAA-MM-JJ (période personnalisée). */
  du: string;
  au: string;
}

export const DEFAULT_PERIOD: PeriodPreset = '30j';

const PRESETS: { key: PeriodPreset; label: string }[] = [
  { key: '24h', label: 'Dernières 24 h' },
  { key: '7j', label: '7 derniers jours' },
  { key: '30j', label: '30 derniers jours' },
  { key: 'annee', label: 'Cette année' },
  { key: 'tout', label: 'Toute la période' },
  { key: 'perso', label: 'Période personnalisée' },
];

const fr = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');

/** Bornes ISO envoyées au serveur pour une période. */
export function periodBounds(p: PeriodValue, now = new Date()): { du: string; au: string } {
  const back = (ms: number) => new Date(now.getTime() - ms).toISOString();
  switch (p.preset) {
    case '24h': return { du: back(86_400_000), au: '' };
    case '7j': return { du: back(7 * 86_400_000), au: '' };
    case '30j': return { du: back(30 * 86_400_000), au: '' };
    case 'annee': return { du: `${now.getFullYear()}-01-01`, au: '' };
    case 'perso': return { du: p.du, au: p.au };
    default: return { du: '', au: '' };
  }
}

/**
 * Barre de filtres propre au journal : période (raccourcis ou dates) et filtre posé
 * depuis une ligne (« Filtrer sur cet élément »), affiché en puce retirable.
 */
@Component({
  selector: 'app-audit-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './audit-filters.html',
  styleUrls: ['./audit-filters.css', './audit-filters-popover.css'],
  host: { '(document:click)': 'onDocClick($event)', '(keydown.escape)': 'close(true)' },
})
export class AuditFilters {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly period = input.required<PeriodValue>();
  /** Libellé de l'élément filtré, vide sinon. */
  readonly element = input('');

  readonly periodChange = output<PeriodValue>();
  readonly clearElement = output<void>();

  protected readonly presets = PRESETS;
  protected readonly open = signal(false);
  protected readonly custom = signal(false);
  protected readonly du = signal('');
  protected readonly au = signal('');
  protected readonly error = signal('');

  protected readonly label = computed(() => {
    const p = this.period();
    if (p.preset !== 'perso') return PRESETS.find(x => x.key === p.preset)?.label ?? '';
    if (p.du && p.au) return `Du ${fr(p.du)} au ${fr(p.au)}`;
    return p.du ? `Depuis le ${fr(p.du)}` : p.au ? `Jusqu’au ${fr(p.au)}` : 'Période personnalisée';
  });

  protected toggle(): void {
    if (this.open()) { this.close(); return; }
    const p = this.period();
    this.custom.set(p.preset === 'perso');
    this.du.set(p.du);
    this.au.set(p.au);
    this.error.set('');
    this.open.set(true);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('.menu [aria-pressed="true"], .menu button')?.focus());
  }

  protected choose(key: PeriodPreset): void {
    if (key === 'perso') {
      this.custom.set(true);
      queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('.custom input')?.focus());
      return;
    }
    this.periodChange.emit({ preset: key, du: '', au: '' });
    this.close(true);
  }

  protected apply(): void {
    const du = this.du();
    const au = this.au();
    if (!du && !au) { this.error.set('Indiquez au moins une date de début ou de fin.'); return; }
    if (du && au && au < du) { this.error.set('La date de fin doit être postérieure à la date de début.'); return; }
    this.periodChange.emit({ preset: 'perso', du, au });
    this.close(true);
  }

  close(refocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    if (refocus) this.host.nativeElement.querySelector<HTMLElement>('.trigger')?.focus();
  }

  protected onDocClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }

  protected onMenuKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.menu__item'));
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  }
}
