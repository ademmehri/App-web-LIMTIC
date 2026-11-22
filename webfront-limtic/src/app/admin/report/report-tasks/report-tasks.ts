import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { ReportTask, TaskTab } from '../../../models/report.model';
import { SECTION_BY_CODE } from '../../../report/report-sections';
import { DataTable } from '../../ui/data-table/data-table';
import { DtActionEvent, DtColumn, DtPrimary } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { PillTone, StatusPill } from '../../ui/status-pill/status-pill';
import { shortDay } from '../report-format';

const STATE: Record<ReportTask['etat'], [string, PillTone]> = {
  BROUILLON: ['Brouillon', 'neutral'],
  SOUMIS: ['À valider', 'warning'],
  REJETE: ['Rejetée', 'danger'],
  ERREUR: ['Bloquant', 'danger'],
  AVERTISSEMENT: ['Avertissement', 'warning'],
};

const ACTION: Record<TaskTab, DtPrimary> = {
  'mes-rubriques': { key: 'go', label: 'Compléter' },
  'a-valider': { key: 'go', label: 'Valider', emphasis: true },
  controles: { key: 'go', label: 'Voir' },
  rejets: { key: 'go', label: 'Corriger', emphasis: true },
};

const TARGET: Record<TaskTab, string> = {
  'mes-rubriques': 'formulaires', 'a-valider': 'validation', controles: 'controles', rejets: 'formulaires',
};

/** « Mes tâches » : onglets Mes rubriques · À valider · Contrôles · Rejets, tableau compact et action par ligne. */
@Component({
  selector: 'app-report-tasks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, DataTable, DtCell, StatusPill],
  templateUrl: './report-tasks.html',
  styleUrl: './report-tasks.css',
})
export class ReportTasks {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly tasks = input<ReportTask[] | null>(null);
  readonly error = input(false);
  readonly year = input.required<number>();
  /** Administrateur ou directeur : file de validation et contrôles. */
  readonly staff = input(false);

  protected readonly tabs = computed(() => {
    const all = this.tasks() ?? [];
    const n = (t: TaskTab) => all.filter(x => x.tab === t).length;
    const list: { key: TaskTab; label: string; count: number }[] = [{ key: 'mes-rubriques', label: this.staff() ? 'Rubriques à compléter' : 'Mes rubriques', count: n('mes-rubriques') }];
    if (this.staff()) list.push({ key: 'a-valider', label: 'À valider', count: n('a-valider') }, { key: 'controles', label: 'Contrôles', count: n('controles') });
    list.push({ key: 'rejets', label: 'Rejets', count: n('rejets') });
    return list;
  });
  protected readonly tab = linkedSignal<TaskTab>(() => (this.staff() ? 'a-valider' : 'mes-rubriques'));
  protected readonly rows = computed(() => (this.tasks() === null ? null : this.tasks()!.filter(t => t.tab === this.tab())));
  protected readonly stateLabel = (t: ReportTask) => STATE[t.etat][0];
  protected readonly stateTone = (t: ReportTask) => STATE[t.etat][1];

  protected readonly columns: DtColumn<ReportTask>[] = [
    { key: 'section', label: 'Rubrique', width: 'xs', value: t => t.section },
    { key: 'element', label: 'Élément', primary: true, hideable: false, width: 'lg', value: t => t.element },
    { key: 'etat', label: 'État', width: 'sm', value: t => STATE[t.etat][0] },
    { key: 'date', label: 'Date', width: 'sm', value: t => t.date },
  ];
  protected readonly key = (t: ReportTask) => t.id;
  protected readonly label = (t: ReportTask) => t.element;
  protected readonly primary = (t: ReportTask) => ACTION[t.tab];
  protected readonly day = shortDay;
  protected readonly sectionName = (code: string) => SECTION_BY_CODE.get(code as never)?.nom ?? code;

  protected readonly emptyTitle = computed(() => ({
    'mes-rubriques': 'Rien à compléter', 'a-valider': 'Aucune ligne en attente', controles: 'Aucun contrôle signalé', rejets: 'Aucun rejet',
  })[this.tab()]);

  protected readonly moreLink = computed(() => ['/admin/rapport', this.year(), TARGET[this.tab()]]);

  protected onAction(e: DtActionEvent<ReportTask>): void {
    const t = e.row;
    this.router.navigate(['/admin/rapport', this.year(), TARGET[t.tab], ...(t.tab === 'mes-rubriques' || t.tab === 'rejets' ? [t.section] : [])]);
  }

  protected onTabKey(e: KeyboardEvent, i: number): void {
    const tabs = this.tabs();
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const target = (next + tabs.length) % tabs.length;
    this.tab.set(tabs[target].key);
    this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.tabs [role="tab"]')[target]?.focus();
  }
}
