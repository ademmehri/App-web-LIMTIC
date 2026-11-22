import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { RecordState, SectionRow } from '../../../../models/report.model';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { RowPermissions } from '../../../../report/form-rules';
import { ReportSectionConfig } from '../../../../report/report-sections.config';
import { missingOf } from '../../../../report/section-cells';
import { CinMask } from '../../../../students/cin-mask/cin-mask';
import { DataTable } from '../../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat } from '../../../ui/data-table/data-table.types';
import { DtCell } from '../../../ui/data-table/dt-cell.directive';
import { PillTone, StatusPill } from '../../../ui/status-pill/status-pill';
import { shortDay } from '../../report-format';

export type RowAction = 'edit' | 'complete' | 'open' | 'submit' | 'withdraw' | 'validate' | 'reject' | 'remove' | 'view';

export const STATE_TONE: Record<RecordState, PillTone> = {
  BROUILLON: 'neutral', SOUMIS: 'warning', VALIDE: 'success', VERROUILLE: 'info', REJETE: 'danger',
};

const DATE_KEYS = new Set(['date', 'debut', 'fin', 'soutenance', 'recrutement']);

/**
 * Tableau d'une rubrique : exactement les colonnes du tableau du rapport (configuration), plus l'état de
 * chaque ligne et ses actions. Une ligne incomplète porte une icône ambre qui nomme ce qui manque ; le CIN
 * n'apparaît qu'à l'administration et à la direction, masqué.
 */
@Component({
  selector: 'app-section-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, DataTable, DtCell, CinMask, StatusPill],
  templateUrl: './section-table.html',
  styleUrl: './section-table.css',
})
export class SectionTable {
  readonly config = input.required<ReportSectionConfig>();
  readonly rows = input<SectionRow[] | null>(null);
  readonly error = input(false);
  /** Administration et direction : colonne CIN (masquée). */
  readonly showCin = input(false);
  readonly permissions = input.required<(row: SectionRow) => RowPermissions>();
  readonly linked = input(false);

  readonly action = output<{ key: RowAction; row: SectionRow }>();
  readonly retry = output<void>();

  protected readonly shortDay = shortDay;
  protected readonly missing = (r: SectionRow) => missingOf(r.code, r.cellules);
  protected readonly stateText = (r: SectionRow) => RECORD_STATE_LABEL[r.etat];
  protected readonly toneOf = (r: SectionRow) => STATE_TONE[r.etat];

  protected readonly columns = computed<DtColumn<SectionRow>[]>(() => {
    const cfg = this.config();
    const cols: DtColumn<SectionRow>[] = [];
    const shown = cfg.colonnes.liste.filter(c => c.kind !== 'cin' || this.showCin());
    shown.forEach((c, i) => cols.push({
      key: c.key, label: c.label, width: c.width === 'lg' ? 'md' : c.width === 'md' ? 'sm' : c.width, primary: i === 0, hideable: i !== 0,
      visible: shown.length <= 6 || i < 5,
      sortable: c.kind !== 'cin' && c.kind !== 'file', searchable: c.kind !== 'cin',
      value: r => (c.kind === 'cin' ? (r.cellules[c.key] ? `•••• ${r.cellules[c.key]!.slice(-4)}` : null) : r.cellules[c.key]),
    }));
    cols.push({ key: 'etat', label: 'État', width: 'sm', hideable: false, value: r => RECORD_STATE_LABEL[r.etat] });
    return cols;
  });

  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (s: RecordState[]) => (rows ? rows.filter(r => s.includes(r.etat)).length : undefined);
    return [
      { label: 'Total', icon: 'layers', value: rows?.length, apply: { filters: { etat: '' } } },
      { label: 'Validées', icon: 'check', value: n(['VALIDE', 'VERROUILLE']), apply: { filters: { etat: 'VALIDE' } } },
      { label: 'À valider', icon: 'clock', value: n(['SOUMIS']), apply: { filters: { etat: 'SOUMIS' } } },
      { label: 'Rejetées', icon: 'alert', value: n(['REJETE']), apply: { filters: { etat: 'REJETE' } } },
    ];
  });

  protected readonly filters: DtFilter<SectionRow>[] = [
    {
      key: 'etat', label: 'État',
      options: (['BROUILLON', 'SOUMIS', 'VALIDE', 'VERROUILLE', 'REJETE'] as RecordState[]).map(s => ({ value: s, label: RECORD_STATE_LABEL[s] })),
      match: (r, v) => (v === 'VALIDE' ? r.etat === 'VALIDE' || r.etat === 'VERROUILLE' : r.etat === v),
    },
    { key: 'complet', label: 'Complétude', options: [{ value: 'incomplet', label: 'Lignes incomplètes' }, { value: 'complet', label: 'Lignes complètes' }],
      match: (r, v) => (this.missing(r).length > 0) === (v === 'incomplet') },
  ];

  protected readonly primary = (r: SectionRow): DtPrimary | null => {
    const p = this.permissions()(r);
    if (p.validate) return { key: 'validate', label: 'Valider', emphasis: true };
    if (this.missing(r).length && (p.edit || (this.linked() && r.origine))) return { key: 'complete', label: 'Compléter' };
    if (p.submit) return { key: 'submit', label: 'Soumettre' };
    return this.linked() && r.origine ? { key: 'open', label: 'Ouvrir la fiche' } : { key: 'view', label: 'Voir' };
  };

  protected readonly actions = computed<DtAction<SectionRow>[]>(() => {
    const p = this.permissions();
    return [
      { key: 'edit', label: 'Modifier', icon: 'edit', when: r => p(r).edit },
      { key: 'open', label: 'Ouvrir la fiche d’origine', icon: 'external', when: r => this.linked() && !!r.origine },
      { key: 'submit', label: 'Soumettre pour validation', icon: 'upload', when: r => p(r).submit },
      { key: 'withdraw', label: 'Retirer (revenir en brouillon)', icon: 'undo', when: r => p(r).withdraw },
      { key: 'validate', label: 'Valider', icon: 'check', when: r => p(r).validate },
      { key: 'reject', label: 'Rejeter…', icon: 'close', danger: true, when: r => p(r).reject },
      { key: 'remove', label: 'Supprimer', icon: 'trash', danger: true, when: r => p(r).remove },
    ];
  });

  protected readonly key = (r: SectionRow) => r.id;
  protected readonly label = (r: SectionRow) => r.intitule;
  protected readonly dateKeys = [...DATE_KEYS];

  protected onAction(e: DtActionEvent<SectionRow>): void {
    this.action.emit({ key: e.key as RowAction, row: e.row });
  }
}
