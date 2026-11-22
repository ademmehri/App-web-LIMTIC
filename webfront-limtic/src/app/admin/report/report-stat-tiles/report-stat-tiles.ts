import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../../shared/icon/icon';

export interface ReportTile {
  key: string;
  label: string;
  icon: IconName;
  /** `undefined` : chargement ; `null` : indisponible (« — »). */
  value: string | null | undefined;
  hint: string;
  /** Avancement 0–100 (barre fine), `null` sans barre. */
  progress: number | null;
  tone: 'default' | 'warn' | 'danger' | 'ok';
  link: string[];
  query?: Record<string, string>;
  fragment?: string;
}

/** Tuiles d'indicateurs du rapport : grand chiffre, phrase courte, barre fine ; chacune ouvre l'écran correspondant. */
@Component({
  selector: 'app-report-stat-tiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <ul class="tiles">
      @for (t of tiles(); track t.key) {
        <li>
          <a class="tile" [class]="'tile tile--' + t.tone" [routerLink]="t.link" [queryParams]="t.query ?? null" [fragment]="t.fragment">
            <span class="tile__head">
              <span class="tile__label">{{ t.label }}</span>
              <span class="tile__icon"><app-icon [name]="t.icon" [size]="18" /></span>
            </span>
            @if (t.value === undefined) {
              <span class="bo-skeleton tile__sk" aria-hidden="true"></span><span class="visually-hidden">Chargement</span>
            } @else {
              <span class="tile__value" [class.is-na]="t.value === null">{{ t.value ?? '—' }}@if (t.value === null) {<span class="visually-hidden"> donnée indisponible</span>}</span>
            }
            <span class="tile__foot">
              <span class="tile__hint">{{ t.hint }}</span>
              @if (t.progress !== null && t.value !== undefined) {
                <span class="bar" aria-hidden="true"><span class="bar__fill" [class]="'bar__fill w' + t.progress"></span></span>
              }
            </span>
          </a>
        </li>
      }
    </ul>
  `,
  styleUrls: ['./report-stat-tiles.css', '../report-bars.css'],
})
export class ReportStatTiles {
  readonly tiles = input.required<ReportTile[]>();
}
