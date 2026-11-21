import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { LegalHighlight } from '../../models/legal.model';

/** Encadré « En bref » : les points clés de la page, chacun avec un pictogramme. */
@Component({
  selector: 'app-legal-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="summary" aria-labelledby="legal-summary-title">
      <h2 class="summary__title" id="legal-summary-title">En bref</h2>
      <ul class="summary__list">
        @for (item of items(); track $index) {
          <li class="summary__item">
            <span class="summary__icon"><app-icon [name]="item.icone" [size]="18" /></span>
            <span>{{ item.texte }}</span>
          </li>
        }
      </ul>
    </section>
  `,
  styleUrl: './legal-summary.css',
})
export class LegalSummary {
  readonly items = input.required<LegalHighlight[]>();
}
