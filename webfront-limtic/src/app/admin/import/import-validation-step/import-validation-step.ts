import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, output, signal } from '@angular/core';

import { ImportIssue, ImportVerification } from '../../../models/import.model';
import { Icon } from '../../../shared/icon/icon';
import { FieldDef, TARGETS, importableFields } from '../../core/entity-fields';
import { downloadBlob, toCsv, today } from '../../ui/csv';
import { DataTable } from '../../ui/data-table/data-table';
import { DtColumn, DtFilter, DtStat } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { displayValue } from '../import-mapping';
import { buildWorkbook } from '../import-parse';
import { ImportTable } from '../import-state';

export type ServerCheck = 'checking' | 'ok' | 'error';

interface IssueRow {
  key: string;
  issue: ImportIssue;
  table: number;
  field: FieldDef | undefined;
  sheet: string;
  label: string;
  shown: string;
  /** Colonne du fichier à corriger, `null` si le champ n'est pas associé. */
  col: number | null;
}

/** Étape 3 : résumé, lignes à problème (corrigibles sur place), fichier des erreurs, choix de l'import. */
@Component({
  selector: 'app-import-validation-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, DataTable, DtCell, StatusPill],
  templateUrl: './import-validation-step.html',
  styleUrls: ['../import-step.css', './import-validation-step.css'],
})
export class ImportValidationStep {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly tables = model.required<ImportTable[]>();
  readonly verification = input.required<ImportVerification | null>();
  readonly server = input<ServerCheck>('checking');
  readonly checkedAt = input('');
  readonly statusLabel = input('Validé');
  readonly report = input(false);

  readonly corrected = output<void>();
  readonly recheck = output<void>();
  readonly back = output<void>();
  readonly redeposit = output<void>();
  readonly start = output<void>();

  protected readonly editing = signal<string | null>(null);
  protected readonly draft = signal('');
  protected readonly hint = signal('');

  protected readonly rows = computed<IssueRow[]>(() => {
    const v = this.verification();
    if (!v) return [];
    const tables = this.tables();
    return v.problemes.map((issue, i) => {
      const table = Math.max(0, tables.findIndex(t => t.target === issue.type && t.rows.some(r => r.line === issue.ligne)));
      const field = importableFields(issue.type).find(f => f.key === issue.champ);
      const t = tables[table];
      return {
        key: `${i}-${issue.type}-${issue.ligne}-${issue.champ}`,
        issue, table, field,
        sheet: t?.sheet ?? TARGETS[issue.type].label,
        label: field?.label ?? issue.champ,
        shown: field ? displayValue(field, issue.valeur) : issue.valeur,
        col: t?.mapping[issue.champ] ?? null,
      };
    });
  });

  protected readonly valid = computed(() => {
    const v = this.verification();
    return v ? v.lignesLues - v.erreurs : 0;
  });

  protected readonly stats = computed<DtStat[]>(() => {
    const v = this.verification();
    return [
      { label: 'Lignes lues', value: v?.lignesLues, icon: 'list' },
      { label: 'Prêtes à importer', value: v?.pretes, icon: 'check', hint: 'Aucun problème' },
      { label: 'Avec avertissement', value: v?.avertissements, icon: 'info', hint: 'Importées quand même', apply: { filters: { niveau: 'AVERTISSEMENT' } } },
      { label: 'En erreur', value: v?.erreurs, icon: 'alert', hint: 'Non importées', apply: { filters: { niveau: 'ERREUR' } } },
    ];
  });

  protected readonly columns = computed<DtColumn<IssueRow>[]>(() => [
    { key: 'ligne', label: 'Ligne', value: r => r.issue.ligne, width: 'xs', hideable: false },
    ...(this.report() ? [{ key: 'feuille', label: 'Feuille', value: (r: IssueRow) => r.sheet, width: 'sm' as const }] : []),
    { key: 'champ', label: 'Champ', value: r => r.label, width: 'sm' },
    { key: 'valeur', label: 'Valeur', value: r => r.shown, sortable: false, width: 'md' },
    { key: 'message', label: 'Problème', value: r => r.issue.message, sortable: false, primary: true, width: 'lg' },
    { key: 'niveau', label: 'Gravité', value: r => (r.issue.niveau === 'ERREUR' ? 'Erreur' : 'Avertissement'), width: 'sm' },
  ]);

  protected readonly filters: DtFilter<IssueRow>[] = [
    { key: 'niveau', label: 'Gravité', options: [{ value: 'ERREUR', label: 'Erreurs' }, { value: 'AVERTISSEMENT', label: 'Avertissements' }], match: (r, v) => r.issue.niveau === v },
  ];

  protected readonly rowKey = (r: IssueRow) => r.key;
  protected readonly rowLabel = (r: IssueRow) => `ligne ${r.issue.ligne}, ${r.label}`;

  protected edit(r: IssueRow): void {
    this.editing.set(r.key);
    this.draft.set(r.field?.kind === 'cin' ? '' : this.tables()[r.table]?.rows.find(x => x.line === r.issue.ligne)?.cells[r.col!] ?? '');
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLInputElement>('.fix input')?.focus());
  }

  protected save(r: IssueRow): void {
    if (r.col === null) return;
    const value = this.draft().trim();
    this.tables.update(list => list.map((t, i) => (i !== r.table ? t : {
      ...t,
      rows: t.rows.map(row => (row.line !== r.issue.ligne ? row : { ...row, cells: Object.assign([...row.cells], { [r.col!]: value }) })),
    })));
    this.editing.set(null);
    this.corrected.emit();
  }

  protected fixFirst(): void {
    const btn = this.host.nativeElement.querySelector<HTMLElement>('.fix-btn');
    if (btn) {
      btn.scrollIntoView({ block: 'center', behavior: 'smooth' });
      btn.focus({ preventScroll: true });
      this.hint.set('Corrigez les valeurs dans le tableau, ou téléchargez le fichier des erreurs pour les corriger dans Excel.');
    } else {
      this.hint.set('Ces erreurs portent sur des colonnes absentes du fichier : téléchargez le fichier des erreurs, complétez-le dans Excel, puis déposez-le à nouveau.');
    }
  }

  /** Lignes en erreur avec leurs colonnes d'origine, plus « Ligne d'origine » et « Problèmes ». */
  protected async downloadErrors(): Promise<void> {
    const v = this.verification();
    if (!v) return;
    const sheets = this.tables().map(t => {
      const byLine = new Map<number, string[]>();
      for (const i of v.problemes) if (i.type === t.target && i.niveau === 'ERREUR') byLine.set(i.ligne, [...(byLine.get(i.ligne) ?? []), i.message]);
      const rows = t.rows.filter(r => byLine.has(r.line)).map(r => [...t.headers.map((_, c) => r.cells[c] ?? ''), String(r.line), byLine.get(r.line)!.join(' ; ')]);
      return { name: t.sheet ?? 'Erreurs', header: [...t.headers, 'Ligne d’origine', 'Problèmes'], rows };
    }).filter(s => s.rows.length);
    if (!sheets.length) return;
    if (sheets.length === 1 && !this.report()) {
      downloadBlob(toCsv(sheets[0].header, sheets[0].rows), `erreurs-import-${today()}.csv`);
    } else {
      downloadBlob(await buildWorkbook(sheets.map(s => ({ name: s.name, rows: [s.header, ...s.rows] }))), `erreurs-import-${today()}.xlsx`);
    }
  }
}
