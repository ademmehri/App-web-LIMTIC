import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { DonutSlice } from '../chart.types';

const R = 58;
const C = 2 * Math.PI * R;
const GAP = 3;

/** Anneau de répartition : total au centre, légende avec valeurs et pourcentages. */
@Component({
  selector: 'app-donut-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './donut-card.html',
  styleUrls: ['./donut-card.css'],
})
export class DonutCard {
  readonly heading = input.required<string>();
  readonly subtitle = input('');
  readonly slices = input.required<DonutSlice[]>();
  readonly caption = input('au total');
  /** Valeur affichée au centre à la place du total (« 74 % »). */
  readonly centerValue = input<string | null>(null);
  readonly loading = input(false);
  readonly emptyText = input('Aucune donnée à répartir.');

  protected readonly hovered = signal<string | null>(null);
  protected readonly r = R;

  protected readonly total = computed(() => this.slices().reduce((s, x) => s + x.value, 0));

  protected readonly arcs = computed(() => {
    const total = this.total();
    if (!total) return [];
    let start = 0;
    const single = this.slices().length === 1;
    return this.slices().map(s => {
      const len = (s.value / total) * C;
      const arc = {
        ...s,
        dash: `${Math.max(0, len - (single ? 0 : GAP))} ${C}`,
        offset: -start,
        pct: Math.round((s.value / total) * 100),
      };
      start += len;
      return arc;
    });
  });
}
