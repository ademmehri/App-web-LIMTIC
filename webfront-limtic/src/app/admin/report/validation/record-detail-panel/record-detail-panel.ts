import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { RecordDetail, RecordEvent } from '../../../../models/report.model';
import { ReportService } from '../../../../services/report.service';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { SECTION_CONFIG } from '../../../../report/report-sections.config';
import { missingOf } from '../../../../report/section-cells';
import { CinMask } from '../../../../students/cin-mask/cin-mask';
import { Avatar } from '../../../ui/avatar/avatar';
import { SidePanel } from '../../../ui/side-panel/side-panel';
import { StatusPill } from '../../../ui/status-pill/status-pill';
import { STATE_TONE } from '../../forms/section-table/section-table';
import { dateTime, shortDay } from '../../report-format';
import { RowAbility } from '../validation-table/validation-table';

const EVENT_LABEL: Record<RecordEvent['etat'], string> = {
  CREE: 'Saisie', MODIFIE: 'Modifiée', BROUILLON: 'Retirée (brouillon)', SOUMIS: 'Soumise', VALIDE: 'Validée', VERROUILLE: 'Verrouillée', REJETE: 'Rejetée',
};

/**
 * Détail d'une ligne à valider : informations du tableau du rapport, problèmes (champs manquants, doublon
 * probable), historique, pièce jointe, boutons Valider / Rejeter. Raccourcis : V valider, R rejeter,
 * ↑ / ↓ ligne précédente ou suivante.
 */
@Component({
  selector: 'app-record-detail-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, SidePanel, StatusPill, CinMask],
  templateUrl: './record-detail-panel.html',
  styleUrl: './record-detail-panel.css',
  host: { '(keydown)': 'onKey($event)' },
})
export class RecordDetailPanel {
  private readonly service = inject(ReportService);

  readonly id = input.required<string>();
  readonly year = input.required<number>();
  readonly me = input('');
  readonly ability = input.required<RowAbility>();
  readonly showCin = input(false);
  readonly busy = input(false);
  /** Position dans la liste (« 3 sur 12 »). */
  readonly position = input('');
  readonly refresh = input(0);

  readonly validate = output<void>();
  readonly reject = output<void>();
  readonly prev = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();

  private readonly state = toSignal(
    toObservable(computed(() => ({ id: this.id(), r: this.refresh() }))).pipe(switchMap(k => this.service.recordDetail(this.year(), k.id, this.me()).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<RecordDetail> },
  );
  protected readonly detail = computed(() => (this.state().status === 'ok' ? (this.state() as { data: RecordDetail }).data : null));
  protected readonly failed = computed(() => this.state().status === 'error');

  protected readonly config = computed(() => (this.detail() ? SECTION_CONFIG.get(this.detail()!.row.code)! : null));
  protected readonly cells = computed(() => {
    const d = this.detail();
    const c = this.config();
    if (!d || !c) return [];
    return c.colonnes.liste.filter(col => col.kind !== 'cin' || this.showCin()).map(col => {
      const v = d.row.cellules[col.key];
      return { key: col.key, label: col.label, kind: col.kind, value: col.kind === 'date' && v ? shortDay(v) : v };
    });
  });
  protected readonly problems = computed(() => {
    const d = this.detail();
    if (!d) return [];
    return [...missingOf(d.row.code, d.row.cellules), ...(d.doublon ? [`Doublon probable : ${d.doublon}`] : [])];
  });

  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly stateTone = STATE_TONE;
  protected readonly eventLabel = EVENT_LABEL;
  protected readonly dateTime = dateTime;
  protected readonly shortDay = shortDay;

  protected onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('.bo-dialog')) return;
    const submitted = this.detail()?.row.etat === 'SOUMIS';
    if ((e.key === 'v' || e.key === 'V') && submitted && this.ability().validate && !this.busy()) { e.preventDefault(); this.validate.emit(); }
    else if ((e.key === 'r' || e.key === 'R') && submitted && this.ability().reject && !this.busy()) { e.preventDefault(); this.reject.emit(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); this.next.emit(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.prev.emit(); }
  }
}
