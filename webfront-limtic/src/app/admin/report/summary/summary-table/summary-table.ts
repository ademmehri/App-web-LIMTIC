import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { SectionCode, SummaryLineDetail } from '../../../../models/report.model';
import { SECTION_CONFIG, SUMMARY_LINE, SUMMARY_PARTS, SummaryLineDef } from '../../../../report/report-sections.config';
import { Delta, deltaOf } from '../../../../report/report-summary';
import { SummaryRowDetails } from '../summary-row-details/summary-row-details';

export type LineState = 'COMPLETE' | 'PROVISOIRE' | 'NEANT';
export interface SummaryRow {
  def: SummaryLineDef;
  line: SummaryLineDetail;
  state: LineState;
}

type ColKey = 'prev' | 'delta' | 'source' | 'state';
const COLS: { key: ColKey; label: string }[] = [
  { key: 'prev', label: 'Année précédente' },
  { key: 'delta', label: 'Écart' },
  { key: 'source', label: 'Source' },
  { key: 'state', label: 'État' },
];

const STATE: Record<LineState, { label: string; tone: string }> = {
  COMPLETE: { label: 'Complète', tone: 'success' },
  PROVISOIRE: { label: 'Provisoire', tone: 'info' },
  NEANT: { label: 'Néant', tone: 'plain' },
};

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Tableau récapitulatif officiel (I-1 à III-3), en lecture seule : valeurs calculées, écart avec l'année
 * précédente, rubrique source et état. Chaque ligne se déplie (règle de calcul, éléments comptés).
 */
@Component({
  selector: 'app-summary-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, SummaryRowDetails],
  templateUrl: './summary-table.html',
  styleUrls: ['./summary-table.css', './summary-table-tools.css'],
  host: { '(document:click)': 'onDocClick($event)', '(document:keydown.escape)': 'menu.set(null)' },
})
export class SummaryTable {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** `null` : chargement. */
  readonly rows = input<SummaryRow[] | null>(null);
  readonly year = input.required<number>();
  readonly hasPrevious = input(false);
  readonly closed = input(false);
  /** Valeurs calculées dans le navigateur, sans liste d'éléments. */
  readonly preview = input(false);
  readonly excelAvailable = input(false);

  readonly export = output<'csv' | 'xlsx'>();

  protected readonly cols = COLS;
  protected readonly stateMeta = STATE;
  protected readonly q = signal('');
  protected readonly hidden = signal<ReadonlySet<ColKey>>(new Set());
  protected readonly compact = signal(false);
  protected readonly groupParts = signal(true);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly menu = signal<'search' | 'columns' | 'custom' | 'export' | null>(null);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('search');

  constructor() {
    effect(() => {
      if (this.menu() === 'search') this.searchInput()?.nativeElement.focus();
    });
  }

  protected readonly show = (k: ColKey) => !this.hidden().has(k) && (k !== 'prev' && k !== 'delta' ? true : this.hasPrevious());

  protected readonly filtered = computed(() => {
    const t = norm(this.q().trim());
    return (this.rows() ?? []).filter(r => !t || norm(`${r.def.code} ${r.def.intitule} ${r.def.section} ${SECTION_CONFIG.get(r.def.section)!.titre}`).includes(t));
  });
  protected readonly parts = computed(() => {
    const rows = this.filtered();
    if (!this.groupParts()) return [{ key: 'all', label: '', rows }];
    return SUMMARY_PARTS.map(p => ({ key: p.key, label: p.label, rows: rows.filter(r => r.def.part === p.key) })).filter(p => p.rows.length);
  });
  protected readonly colCount = computed(() => 3 + COLS.filter(c => this.show(c.key)).length + 1);

  protected delta(r: SummaryRow): Delta | null {
    return deltaOf(r.line.valeur, r.line.precedent);
  }

  protected sectionTitle(code: SectionCode): string {
    return SECTION_CONFIG.get(code)!.titreCourt;
  }

  protected isOpen(code: string): boolean {
    return this.expanded().has(code);
  }

  toggle(code: string, open?: boolean): void {
    this.expanded.update(s => {
      const next = new Set(s);
      if (open ?? !next.has(code)) next.add(code); else next.delete(code);
      return next;
    });
  }

  protected toggleCol(k: ColKey): void {
    this.hidden.update(s => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  protected openMenu(m: 'search' | 'columns' | 'custom' | 'export', e: Event): void {
    e.stopPropagation();
    this.menu.set(this.menu() === m ? null : m);
  }

  protected pickExport(f: 'csv' | 'xlsx'): void {
    this.menu.set(null);
    this.export.emit(f);
  }

  protected onDocClick(e: Event): void {
    const m = this.menu();
    if (m && m !== 'search' && !(e.target as HTMLElement).closest('.pop, .tool')) this.menu.set(null);
    if (m === 'search' && !this.q() && !this.host.nativeElement.querySelector('.search')?.contains(e.target as Node)) this.menu.set(null);
  }

  protected readonly label = (code: string) => SUMMARY_LINE.get(code)!.intitule;
}
