import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { CampaignTask } from '../../../models/report.model';
import { dayMonth } from '../report-format';

const DAY = 86_400_000;
const STATE: Record<CampaignTask['etat'], string> = { FAIT: 'Fait', EN_COURS: 'En cours', A_FAIRE: 'À faire' };

/** Jours entre aujourd'hui et une date AAAA-MM-JJ (négatif si passée). */
export function daysUntil(iso: string, now = new Date()): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
}

/** « Mes tâches » : état (fait, en cours, à faire), titre, phrase courte et pastille d'échéance. */
@Component({
  selector: 'app-my-tasks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="bo-card" aria-labelledby="my-tasks-title" id="taches">
      <header class="bo-card__head">
        <h2 class="bo-card__title" id="my-tasks-title"><app-icon name="check" [size]="18" />Mes tâches</h2>
        @if (open() !== null) { <span class="sub">{{ open() }} à faire</span> }
      </header>
      <div class="bo-card__body">
        @if (error()) {
          <p class="empty">Vos tâches ne sont pas disponibles pour le moment.</p>
        } @else if (tasks() === null) {
          <span class="bo-skeleton sk" aria-hidden="true"></span><span class="bo-skeleton sk" aria-hidden="true"></span>
        } @else if (!view().length) {
          <p class="empty">{{ emptyText() }}</p>
        } @else {
          <ul class="list">
            @for (t of view(); track t.id) {
              <li>
                <button type="button" class="row" [class.is-done]="t.etat === 'FAIT'" (click)="openTask.emit(t)">
                  <span class="state" [class]="'state state--' + t.etat.toLowerCase()" aria-hidden="true">
                    @if (t.etat === 'FAIT') { <app-icon name="check" [size]="12" /> }
                  </span>
                  <span class="row__text">
                    <span class="row__title">
                      <span class="visually-hidden">{{ stateLabel[t.etat] }} : </span>{{ t.titre }}
                    </span>
                    <span class="row__detail">{{ t.detail }}</span>
                  </span>
                  @if (t.due; as d) { <span class="due" [class]="'due due--' + d.tone"><span class="visually-hidden">Échéance : </span>{{ d.text }}</span> }
                </button>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styleUrl: './my-tasks.css',
})
export class MyTasks {
  readonly tasks = input<CampaignTask[] | null>(null);
  readonly error = input(false);
  readonly emptyText = input('Aucune tâche pour le moment.');

  readonly openTask = output<CampaignTask>();

  protected readonly stateLabel = STATE;
  protected readonly open = computed(() => {
    const t = this.tasks();
    return t ? t.filter(x => x.etat !== 'FAIT').length : null;
  });

  protected readonly view = computed(() => (this.tasks() ?? []).map(t => {
    if (!t.echeance || t.etat === 'FAIT') return { ...t, due: null };
    const d = daysUntil(t.echeance);
    const due = d < 0 ? { text: 'En retard', tone: 'late' } : d === 0 ? { text: 'Aujourd’hui', tone: 'soon' } : d === 1 ? { text: 'Demain', tone: 'soon' }
      : { text: dayMonth(t.echeance), tone: d <= 7 ? 'soon' : 'plain' };
    return { ...t, due };
  }));
}
