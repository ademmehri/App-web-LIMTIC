import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { RecommendationsStore } from '../recommendations-store';

/**
 * « Recommandé pour vous » : grille de cartes (accueil) ou liste compacte
 * (colonne de droite). Score de pertinence affiché discrètement.
 */
@Component({
  selector: 'app-recommendations-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './recommendations-panel.html',
  styleUrl: './recommendations-panel.css',
  host: { '[class.is-compact]': 'variant() === "list"' },
})
export class RecommendationsPanel {
  readonly variant = input<'cards' | 'list'>('cards');
  readonly limit = input(4);

  protected readonly store = inject(RecommendationsStore);
  protected readonly items = computed(() => {
    const s = this.store.state();
    return s.status === 'ok' ? s.data.slice(0, this.limit()) : [];
  });
  protected readonly skeletons = computed(() => Array.from({ length: this.variant() === 'list' ? 3 : 4 }, (_, i) => i));

  /** Score API 0–100 (certaines réponses le donnent sur 0–1). */
  protected percent(score: number): number {
    return Math.round(score <= 1 ? score * 100 : score);
  }
}
