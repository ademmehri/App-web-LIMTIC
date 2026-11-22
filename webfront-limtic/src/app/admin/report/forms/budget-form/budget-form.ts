import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { BudgetForm as Budget, BudgetLine } from '../../../../models/report.model';
import { ReportService } from '../../../../services/report.service';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { UnsavedChangesBar } from '../../../settings/unsaved-changes-bar/unsaved-changes-bar';
import { StatusPill } from '../../../ui/status-pill/status-pill';
import { dateTime, shortDay } from '../../report-format';
import { STATE_TONE } from '../section-table/section-table';

const TND = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** Montant saisi au format français (« 12 500,250 ») ; `null` si vide, `NaN` si invalide. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[\s  ]/g, '').replace(',', '.');
  if (!t) return null;
  return /^\d+(\.\d{0,3})?$/.test(t) ? Number(t) : NaN;
}

interface Row { rubrique: string; alloue: string; engage: string }

/**
 * F18 « Budget » : une ligne par rubrique budgétaire (crédits alloués et engagés, reliquat calculé), totaux,
 * date d'arrêté lue dans la campagne, alerte si l'engagé dépasse l'alloué. Montants en dinars, format français.
 */
@Component({
  selector: 'app-budget-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, UnsavedChangesBar, StatusPill],
  templateUrl: './budget-form.html',
  styleUrl: './budget-form.css',
})
export class BudgetForm implements OnInit {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);

  readonly year = input.required<number>();
  readonly me = input('');
  readonly canEdit = input(false);
  readonly readOnly = input(false);

  readonly changed = output<void>();

  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly stateTone = STATE_TONE;
  protected readonly dateTime = dateTime;
  protected readonly shortDay = shortDay;

  protected readonly data = signal<Budget | null>(null);
  protected readonly error = signal(false);
  protected readonly rows = signal<Row[]>([]);
  private readonly initial = signal('');
  protected readonly busy = signal(false);

  protected readonly editable = computed(() => this.canEdit() && !this.readOnly() && this.data()?.etat !== 'VERROUILLE' && this.data()?.etat !== 'SOUMIS');
  protected readonly dirty = computed(() => JSON.stringify(this.rows()) !== this.initial());

  protected readonly view = computed(() => this.rows().map(r => {
    const a = parseAmount(r.alloue);
    const e = parseAmount(r.engage);
    const bad = Number.isNaN(a) || Number.isNaN(e);
    const reliquat = !bad && a !== null && e !== null ? a - e : null;
    return { ...r, a, e, bad, aBad: Number.isNaN(a), eBad: Number.isNaN(e), reliquat, over: reliquat !== null && reliquat < 0, noName: !r.rubrique.trim() && (r.alloue || r.engage) };
  }));
  protected readonly totals = computed(() => {
    const v = this.view().filter(r => !r.bad);
    const sum = (k: 'a' | 'e') => v.reduce((n, r) => n + (r[k] ?? 0), 0);
    const a = sum('a');
    const e = sum('e');
    return { a, e, r: a - e };
  });
  protected readonly named = computed(() => this.view().some(r => !!r.rubrique.trim()));
  protected readonly invalid = computed(() => this.view().some(r => r.bad || r.noName));
  protected readonly overCount = computed(() => this.view().filter(r => r.over).length);

  ngOnInit(): void {
    this.service.budget(this.year()).subscribe({
      next: d => {
        this.data.set(d);
        const rows = d.lignes.map(l => ({ rubrique: l.rubrique, alloue: l.alloue === null ? '' : TND.format(l.alloue), engage: l.engage === null ? '' : TND.format(l.engage) }));
        this.rows.set(rows.length ? rows : [{ rubrique: '', alloue: '', engage: '' }]);
        this.initial.set(JSON.stringify(this.rows()));
      },
      error: () => this.error.set(true),
    });
  }

  protected money(n: number | null): string {
    return n === null ? '—' : TND.format(n);
  }

  protected set(i: number, key: keyof Row, e: Event): void {
    const value = (e.target as HTMLInputElement).value;
    this.rows.update(rows => rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  }

  /** Reformate le montant à la sortie du champ (« 12500,5 » → « 12 500,500 »). */
  protected tidy(i: number, key: 'alloue' | 'engage'): void {
    const n = parseAmount(this.rows()[i][key]);
    if (n !== null && !Number.isNaN(n)) this.rows.update(rows => rows.map((r, j) => (j === i ? { ...r, [key]: TND.format(n) } : r)));
  }

  protected add(): void {
    this.rows.update(r => [...r, { rubrique: '', alloue: '', engage: '' }]);
    queueMicrotask(() => document.querySelector<HTMLInputElement>(`#budget-r-${this.rows().length - 1}`)?.focus());
  }

  protected remove(i: number): void {
    this.rows.update(r => r.filter((_, j) => j !== i));
  }

  protected discard(): void {
    this.rows.set(JSON.parse(this.initial()));
  }

  protected save(submit = false): void {
    if (this.invalid()) { this.toast.error('Corrigez les montants ou les rubriques signalés avant d’enregistrer.'); return; }
    const lignes: BudgetLine[] = this.view().filter(r => r.rubrique.trim()).map(r => ({ rubrique: r.rubrique.trim(), alloue: r.a, engage: r.e }));
    this.busy.set(true);
    this.service.saveBudget(this.year(), lignes, submit, this.me()).subscribe({
      next: d => {
        this.busy.set(false);
        this.data.set(d);
        this.initial.set(JSON.stringify(this.rows()));
        this.toast.success(submit ? 'Budget soumis pour validation.' : 'Budget enregistré.');
        this.changed.emit();
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement du budget a échoué.')); },
    });
  }
}
