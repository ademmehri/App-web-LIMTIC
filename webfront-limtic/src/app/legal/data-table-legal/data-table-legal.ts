import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';

export interface LegalTableRow {
  donnee: string;
  detail: string;
  pourquoi: string;
  base: string;
  duree: string;
  /** Durée à compléter par le laboratoire. */
  dureeManquante: boolean;
  acces: string;
}

/**
 * Tableau des données collectées (Donnée · Pourquoi · Base · Durée de conservation · Qui y a accès).
 * Sous 768 px, chaque ligne devient une carte dont les cellules gardent leur intitulé.
 * Encapsulation désactivée : le tableau s'insère dans le contenu de l'article (`.legal-article`).
 */
@Component({
  selector: 'app-data-table-legal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="legal-data">
      <table class="legal-data__table" role="table">
        <caption class="visually-hidden">Données collectées par le site</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Donnée</th>
            <th scope="col" role="columnheader">Pourquoi</th>
            <th scope="col" role="columnheader">Base</th>
            <th scope="col" role="columnheader">Durée de conservation</th>
            <th scope="col" role="columnheader">Qui y a accès</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          @for (r of rows(); track r.donnee) {
            <tr role="row">
              <th scope="row" role="rowheader" data-label="Donnée"><strong>{{ r.donnee }}</strong><span>{{ r.detail }}</span></th>
              <td role="cell" data-label="Pourquoi">{{ r.pourquoi }}</td>
              <td role="cell" data-label="Base">{{ r.base }}</td>
              <td role="cell" data-label="Durée de conservation">@if (r.dureeManquante) { <mark>{{ r.duree }}</mark> } @else { {{ r.duree }} }</td>
              <td role="cell" data-label="Qui y a accès">{{ r.acces }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './data-table-legal.css',
})
export class DataTableLegal {
  readonly rows = input.required<LegalTableRow[]>();
}
