import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { SectionProgress, SectionState } from '../../../models/report.model';
import { SECTION_BY_CODE, STATE_LABEL, pct, stateOf } from '../../../report/report-sections';
import { PillTone, StatusPill } from '../../ui/status-pill/status-pill';
import { plural } from '../report-format';

const TONE: Record<SectionState, PillTone> = {
  NON_COMMENCEE: 'neutral', EN_COURS: 'info', A_VALIDER: 'warning', COMPLETE: 'success', NEANT: 'forest',
};

export type SectionAction = 'neant' | 'unneant' | 'remind';

/** Ligne d'une rubrique : code, nom, responsable, lignes, barre d'avancement, état, accès au formulaire. */
@Component({
  selector: 'app-section-progress-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, StatusPill],
  templateUrl: './section-progress-row.html',
  styleUrls: ['./section-progress-row.css', '../report-bars.css'],
  host: { '(document:click)': 'onDocClick($event)', '(document:keydown.escape)': 'menuOpen.set(false)' },
})
export class SectionProgressRow {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly section = input.required<SectionProgress>();
  readonly year = input.required<number>();
  readonly late = input(false);
  readonly canManage = input(false);
  readonly action = output<SectionAction>();

  protected readonly menuOpen = signal(false);
  protected readonly def = computed(() => SECTION_BY_CODE.get(this.section().code)!);
  protected readonly state = computed(() => stateOf(this.section()));
  protected readonly stateLabel = computed(() => STATE_LABEL[this.state()]);
  protected readonly tone = computed(() => TONE[this.state()]);
  protected readonly percent = computed(() => {
    const s = this.section();
    return s.neant ? 100 : pct(s.validees, s.total);
  });
  protected readonly lines = computed(() => {
    const s = this.section();
    if (s.neant) return 'Aucun élément cette année';
    if (!s.total) return 'Aucune ligne saisie';
    return `${plural(s.total, 'ligne', 'lignes')} · ${plural(s.validees, 'validée', 'validées')}`;
  });
  protected readonly canNeant = computed(() => this.canManage() && !this.section().neant && this.section().total === 0);

  protected emit(a: SectionAction): void {
    this.menuOpen.set(false);
    this.action.emit(a);
  }

  protected onDocClick(e: MouseEvent): void {
    if (this.menuOpen() && !this.host.nativeElement.querySelector('.more')?.contains(e.target as Node)) this.menuOpen.set(false);
  }
}
