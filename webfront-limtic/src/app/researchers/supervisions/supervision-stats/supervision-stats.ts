import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Supervision } from '../../../models/researcher.model';
import { Loadable } from '../../loadable';
import { PublicationsByYearChart } from '../../publications-by-year-chart/publications-by-year-chart';
import { visibleSupervisions } from '../supervision-utils';

/** Bloc « Encadrements en chiffres » de la colonne latérale. */
@Component({
  selector: 'app-supervision-stats',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PublicationsByYearChart],
  template: `
    <h2 class="title" id="side-supervisions">Encadrements en chiffres</h2>
    @switch (state().status) {
      @case ('loading') { <span class="limtic-skeleton sk" aria-hidden="true"></span> }
      @case ('error') { <p class="muted">Données indisponibles.</p> }
      @default {
        <dl class="figures">
          <div><dt>Thèses soutenues</dt><dd>{{ stats().thesesDone }}</dd></div>
          <div><dt>Thèses en cours</dt><dd>{{ stats().thesesOngoing }}</dd></div>
          <div><dt>Mastères encadrés</dt><dd>{{ stats().masters }}</dd></div>
        </dl>
        <h3 class="subtitle">Soutenances par année</h3>
        <app-publications-by-year-chart [values]="stats().defenses" [noun]="['soutenance', 'soutenances']"
                                        caption="Nombre de soutenances par année"
                                        emptyText="Aucune soutenance pour le moment." />
      }
    }
  `,
  styleUrl: './supervision-stats.css',
})
export class SupervisionStats {
  readonly state = input.required<Loadable<Supervision[]>>();

  protected readonly stats = computed(() => {
    const s = this.state();
    const all = s.status === 'ok' ? visibleSupervisions(s.data) : [];
    const theses = all.filter(x => x.type === 'THESE');
    return {
      thesesDone: theses.filter(x => x.statut === 'SOUTENU').length,
      thesesOngoing: theses.filter(x => x.statut === 'EN_COURS').length,
      masters: all.filter(x => x.type === 'MASTERE').length,
      defenses: all.filter(x => x.statut === 'SOUTENU' && x.dateSoutenance).map(x => Number(x.dateSoutenance!.slice(0, 4))),
    };
  });
}
