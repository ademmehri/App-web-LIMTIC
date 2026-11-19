import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Supervision } from '../../../models/researcher.model';
import { SupervisionCard } from '../supervision-card/supervision-card';
import { TypeFilter, startDate } from '../supervision-utils';

interface Column {
  key: string;
  title: string;
  empty: string;
  items: Supervision[];
  /** Effectif total (peut dépasser les cartes affichées en version compacte). */
  total?: number;
}

/** Vue « Colonnes » : en cours / soutenus, ou 3 colonnes quand le type n'est pas filtré. */
@Component({
  selector: 'app-supervision-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SupervisionCard],
  template: `
    <div class="board" [class.board--three]="columns().length === 3">
      @for (col of columns(); track col.key) {
        <section class="column" [attr.aria-labelledby]="'col-' + col.key">
          <h3 class="column__head" [id]="'col-' + col.key">
            {{ col.title }}
            <span class="column__count">{{ col.total ?? col.items.length }}</span>
          </h3>
          @if (col.items.length) {
            <ul class="column__list">
              @for (s of col.items; track s.id) {
                <li animate.enter="card-enter"><app-supervision-card [supervision]="s" [today]="today()" /></li>
              }
            </ul>
          } @else {
            <p class="column__empty">{{ col.empty }}</p>
          }
        </section>
      }
    </div>
  `,
  styleUrl: './supervision-board.css',
})
export class SupervisionBoard {
  readonly items = input.required<Supervision[]>();
  readonly type = input<TypeFilter>('');
  readonly today = input.required<Date>();
  /** Version compacte (page du directeur) : 2 colonnes, 3 cartes au plus par colonne. */
  readonly compact = input(false);

  protected readonly columns = computed<Column[]>(() => {
    const ongoing = this.items().filter(s => s.statut === 'EN_COURS')
      .sort((a, b) => startDate(a).getTime() - startDate(b).getTime());
    const done = this.items().filter(s => s.statut === 'SOUTENU')
      .sort((a, b) => (b.dateSoutenance ?? '').localeCompare(a.dateSoutenance ?? ''));
    const type = this.type();
    const doneEmpty = type === 'these' ? 'Aucune thèse soutenue pour le moment.'
      : type === 'mastere' ? 'Aucun mémoire de mastère soutenu pour le moment.'
      : 'Aucune soutenance pour le moment.';
    if (this.compact()) {
      return [
        { key: 'encours', title: 'En cours', empty: 'Aucun encadrement en cours.', items: ongoing.slice(0, 3), total: ongoing.length },
        { key: 'soutenus', title: 'Soutenus', empty: doneEmpty, items: done.slice(0, 3), total: done.length },
      ];
    }
    if (!type) {
      return [
        { key: 'theses', title: 'Thèses en cours', empty: 'Aucune thèse en cours.', items: ongoing.filter(s => s.type === 'THESE') },
        { key: 'masteres', title: 'Mastères en cours', empty: 'Aucun mastère en cours.', items: ongoing.filter(s => s.type === 'MASTERE') },
        { key: 'soutenus', title: 'Soutenus', empty: doneEmpty, items: done },
      ];
    }
    return [
      { key: 'encours', title: 'En cours', empty: 'Aucun encadrement en cours.', items: ongoing },
      { key: 'soutenus', title: 'Soutenus', empty: doneEmpty, items: done },
    ];
  });
}
