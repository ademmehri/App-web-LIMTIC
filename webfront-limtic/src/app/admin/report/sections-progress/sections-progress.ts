import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ReportCampaign, SectionCode, SectionProgress } from '../../../models/report.model';
import { GROUPS, SECTIONS, SECTION_BY_CODE, SectionGroup, isLate, pct, stateOf } from '../../../report/report-sections';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { SectionAction, SectionProgressRow } from '../section-progress-row/section-progress-row';

type SortKey = 'ordre' | 'avancement' | 'etat';

const STATE_ORDER = ['NON_COMMENCEE', 'EN_COURS', 'A_VALIDER', 'COMPLETE', 'NEANT'];
const ORDER = new Map(SECTIONS.map((s, i) => [s.code, i]));

/** « Avancement par rubrique » : onglets de regroupement, tri, une ligne par rubrique. */
@Component({
  selector: 'app-sections-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ConfirmDialog, SectionProgressRow],
  templateUrl: './sections-progress.html',
  styleUrl: './sections-progress.css',
})
export class SectionsProgress {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly sections = input<SectionProgress[] | null>(null);
  readonly error = input(false);
  readonly year = input.required<number>();
  readonly campaign = input<ReportCampaign | null>(null);
  readonly canManage = input(false);
  readonly heading = input('Avancement par rubrique');
  readonly subtitle = input('Lignes validées sur l’ensemble des lignes saisies, rubrique par rubrique.');
  readonly emptyText = input('Aucune rubrique à afficher.');
  readonly busy = input(false);

  readonly neant = output<{ code: SectionCode; value: boolean }>();
  readonly remind = output<SectionCode>();

  protected readonly groups = GROUPS;
  protected readonly group = signal<SectionGroup | ''>('');
  protected readonly sort = signal<SortKey>('ordre');
  protected readonly confirming = signal<SectionCode | null>(null);

  protected readonly rows = computed(() => {
    const list = (this.sections() ?? []).filter(s => !this.group() || SECTION_BY_CODE.get(s.code)?.groupe === this.group());
    const by = this.sort();
    return [...list].sort((a, b) => {
      if (by === 'avancement') return pct(a.validees, a.total) - pct(b.validees, b.total) || (ORDER.get(a.code)! - ORDER.get(b.code)!);
      if (by === 'etat') return STATE_ORDER.indexOf(stateOf(a)) - STATE_ORDER.indexOf(stateOf(b)) || (ORDER.get(a.code)! - ORDER.get(b.code)!);
      return ORDER.get(a.code)! - ORDER.get(b.code)!;
    });
  });
  protected readonly confirmName = computed(() => {
    const c = this.confirming();
    return c ? `${c} · ${SECTION_BY_CODE.get(c)!.nom}` : '';
  });

  protected late(s: SectionProgress): boolean {
    return isLate(s, this.campaign());
  }

  protected onAction(s: SectionProgress, a: SectionAction): void {
    if (a === 'neant') this.confirming.set(s.code);
    else if (a === 'unneant') this.neant.emit({ code: s.code, value: false });
    else this.remind.emit(s.code);
  }

  protected confirmNeant(): void {
    const c = this.confirming();
    if (c) this.neant.emit({ code: c, value: true });
    this.confirming.set(null);
  }

  protected onTabKey(e: KeyboardEvent, i: number): void {
    const n = GROUPS.length;
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const target = (next + n) % n;
    this.group.set(GROUPS[target].key);
    this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
  }

  protected setSort(e: Event): void {
    this.sort.set((e.target as HTMLSelectElement).value as SortKey);
  }
}
