import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ReportCampaign, SectionProgress } from '../../../models/report.model';
import { isDone, isLate } from '../../../report/report-sections';
import { Avatar } from '../../ui/avatar/avatar';
import { ReminderTarget } from '../campaign-header/campaign-header';

export interface Contributor {
  nom: string;
  total: number;
  completes: number;
  retard: number;
}

/** Contributeurs : responsables des rubriques, avancement « 3 / 4 rubriques », triés par retard. */
export function contributorsOf(sections: SectionProgress[], campaign: ReportCampaign | null): Contributor[] {
  const map = new Map<string, Contributor>();
  for (const s of sections) {
    if (!s.responsable) continue;
    const c = map.get(s.responsable.nom) ?? { nom: s.responsable.nom, total: 0, completes: 0, retard: 0 };
    c.total++;
    if (isDone(s)) c.completes++;
    if (isLate(s, campaign)) c.retard++;
    map.set(c.nom, c);
  }
  return [...map.values()].sort((a, b) => b.retard - a.retard || (b.total - b.completes) - (a.total - a.completes) || a.nom.localeCompare(b.nom, 'fr'));
}

export const lateTargets = (list: Contributor[]): ReminderTarget[] => list.filter(c => c.retard > 0).map(c => ({ nom: c.nom, retard: c.retard }));

@Component({
  selector: 'app-contributors-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar],
  template: `
    <section class="bo-card" aria-labelledby="contrib-title">
      <header class="bo-card__head head">
        <div>
          <h2 class="bo-card__title" id="contrib-title"><app-icon name="users" [size]="18" />Contributeurs</h2>
          <p class="bo-card__sub">Responsables de la saisie, du plus en retard au plus avancé.</p>
        </div>
        @if (canRemind() && hasLate()) {
          <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" (click)="remind.emit()"><app-icon name="mail" [size]="15" /> Relancer</button>
        }
      </header>
      <div class="bo-card__body">
        @if (list() === null) {
          @for (i of [0, 1, 2]; track i) { <span class="bo-skeleton sk" aria-hidden="true"></span> }
        } @else if (!list()!.length) {
          <div class="bo-empty"><span class="bo-empty__icon"><app-icon name="users" [size]="22" /></span><p>Aucun responsable n’est encore désigné.</p></div>
        } @else {
          <ul class="people">
            @for (c of list(); track c.nom) {
              <li class="person">
                <app-avatar [name]="c.nom" [size]="32" />
                <span class="person__text">
                  <span class="person__name">{{ c.nom }}</span>
                  <span class="person__meta">{{ c.completes }} / {{ c.total }} {{ c.total > 1 ? 'rubriques complètes' : 'rubrique complète' }}</span>
                </span>
                @if (c.retard) { <span class="late">{{ c.retard }} en retard</span> }
                @else if (c.completes === c.total) { <span class="done"><app-icon name="check" [size]="14" /><span class="visually-hidden">Tout est complet</span></span> }
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styleUrl: './contributors-card.css',
})
export class ContributorsCard {
  readonly list = input<Contributor[] | null>(null);
  readonly canRemind = input(false);
  readonly remind = output<void>();

  protected readonly hasLate = computed(() => (this.list() ?? []).some(c => c.retard > 0));
}
