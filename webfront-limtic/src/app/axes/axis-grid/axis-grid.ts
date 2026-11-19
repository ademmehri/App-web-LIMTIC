import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AxisSummary } from '../../models/axis.model';
import { AxisCard } from '../axis-card/axis-card';

/**
 * Grille des cartes d'axes (3 / 2 / 1 colonnes), partagée par /axes et l'accueil.
 * Pour éviter un trou en fin de grille, la première carte s'étend sur deux colonnes
 * quand le nombre d'axes laisse un reste de 2.
 */
@Component({
  selector: 'app-axis-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AxisCard],
  template: `
    @if (loading()) {
      <ul class="grid" aria-hidden="true">
        @for (s of skeletons(); track s) { <li class="limtic-skeleton skeleton"></li> }
      </ul>
    } @else {
      <ul class="grid">
        @for (a of axes(); track a.slug; let first = $first) {
          <li [class.is-wide]="first && widenFirst()"><app-axis-card [axis]="a" [wide]="first && widenFirst()" /></li>
        }
      </ul>
    }
  `,
  styleUrl: './axis-grid.css',
})
export class AxisGrid {
  readonly axes = input<AxisSummary[]>([]);
  readonly loading = input(false);
  readonly skeletonCount = input(3);

  protected readonly skeletons = computed(() => Array.from({ length: this.skeletonCount() }, (_, i) => i));
  protected readonly widenFirst = computed(() => this.axes().length > 3 && this.axes().length % 3 === 2);
}
