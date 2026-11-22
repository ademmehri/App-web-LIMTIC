import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { AttentionKey, AttentionPoint } from '../../../models/report.model';

/**
 * « Points d'attention » : anomalies calculées à partir des données (aucune liste figée), chacune avec
 * son compteur ; chaque ligne ouvre la liste concernée.
 */
@Component({
  selector: 'app-attention-points',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="bo-card" aria-labelledby="attention-title">
      <header class="bo-card__head">
        <h2 class="bo-card__title" id="attention-title"><app-icon name="alert" [size]="18" />Points d’attention</h2>
        @if (points(); as list) { @if (list.length) { <span class="total">{{ list.length }}</span> } }
      </header>
      <div class="bo-card__body">
        @if (error()) {
          <p class="empty">Les points d’attention ne sont pas disponibles pour le moment.</p>
        } @else if (points() === null) {
          <span class="bo-skeleton sk" aria-hidden="true"></span><span class="bo-skeleton sk" aria-hidden="true"></span>
        } @else if (!points()!.length) {
          <p class="empty empty--ok"><app-icon name="check" [size]="16" /> Aucune anomalie détectée dans les données de la campagne.</p>
        } @else {
          <ul class="list">
            @for (p of points(); track p.key) {
              <li>
                <button type="button" class="row" (click)="openPoint.emit(p.key)">
                  <span class="row__text">
                    <span class="row__label">{{ p.label }}</span>
                    @if (p.detail) { <span class="row__detail">{{ p.detail }}</span> }
                  </span>
                  <span class="count" [attr.aria-label]="p.nombre + ' concerné(s)'">{{ p.nombre }}</span>
                  <app-icon class="row__go" name="next" [size]="16" />
                </button>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styleUrl: './attention-points.css',
})
export class AttentionPoints {
  readonly points = input<AttentionPoint[] | null>(null);
  readonly error = input(false);

  readonly openPoint = output<AttentionKey>();
}
