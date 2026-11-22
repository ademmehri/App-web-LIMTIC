import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { AxisCount } from '../../../../models/report.model';
import { widthClass } from '../../../../report/report-summary';

const TOP = 5;

/**
 * « Publications impactées par axe » : une ligne par axe (nombre, part, barre horizontale). Une publication
 * peut relever de plusieurs axes : les parts sont calculées sur le total II-1 et leur somme peut dépasser 100 %.
 */
@Component({
  selector: 'app-axis-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="bo-card card" aria-labelledby="axis-title">
      <header class="bo-card__head">
        <div class="head-text">
          <h2 class="bo-card__title" id="axis-title"><app-icon name="target" [size]="18" />Publications impactées par axe</h2>
          <p class="bo-card__sub">Ligne II-1, {{ total() ?? '—' }} publication{{ (total() ?? 0) > 1 ? 's' : '' }} au total.</p>
        </div>
        @if ((axes()?.length ?? 0) > top) {
          <button type="button" class="bo-btn bo-btn--sm" [attr.aria-expanded]="all()" aria-controls="axis-list" (click)="all.set(!all())">
            {{ all() ? 'Réduire' : 'Voir tout' }} <app-icon name="arrow" [size]="13" />
          </button>
        }
      </header>
      <div class="bo-card__body">
        @if (axes() === undefined) {
          @for (i of [1, 2, 3, 4]; track i) { <span class="bo-skeleton sk" aria-hidden="true"></span> }
        } @else if (!rows().length) {
          <div class="bo-empty"><span class="bo-empty__icon"><app-icon name="target" [size]="22" /></span>
            <p>{{ axes() === null ? 'La répartition par axe sera fournie par le serveur avec le récapitulatif.' : 'Aucune publication impactée validée pour le moment.' }}</p></div>
        } @else {
          <ul class="list" id="axis-list">
            @for (r of rows(); track r.axe) {
              <li class="item">
                <span class="item__name">{{ r.axe }}</span>
                <span class="item__val">{{ r.publications }} <span class="item__pct">({{ r.pct }} %)</span></span>
                <span class="bar item__bar" aria-hidden="true"><span [class]="'bar__fill ' + r.w"></span></span>
              </li>
            }
          </ul>
          <p class="note">Une publication rattachée à plusieurs axes compte pour chacun d’eux.</p>
        }
      </div>
    </section>
  `,
  styleUrls: ['../../report-bars.css'],
  styles: `
    :host { display: block; }
    .card { height: 100%; }
    .head-text { flex: 1; min-width: 0; }
    .sk { height: 30px; margin-bottom: 12px; border-radius: 8px; }
    .list { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
    .item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; }
    .item__name { overflow: hidden; font-size: 13.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
    .item__val { font-size: 13.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .item__pct { color: var(--limtic-text-muted); font-weight: 550; }
    .item__bar { grid-column: 1 / -1; height: 8px; border-radius: 4px; }
    .item__bar .bar__fill { border-radius: 4px; background: var(--chart-2); }
    .note { margin: 14px 0 0; color: var(--bo-faint); font-size: 12px; }
  `,
})
export class AxisBars {
  /** `undefined` : chargement ; `null` : non fourni par le serveur. */
  readonly axes = input<AxisCount[] | null | undefined>(undefined);
  readonly total = input<number | null>(null);

  protected readonly top = TOP;
  protected readonly all = signal(false);
  protected readonly rows = computed(() => {
    const list = this.axes() ?? [];
    const total = this.total() ?? 0;
    const shown = this.all() ? list : list.slice(0, TOP);
    return shown.map(a => ({ ...a, pct: total ? Math.round((a.publications / total) * 100) : 0, w: widthClass(a.publications, total) }));
  });
}
