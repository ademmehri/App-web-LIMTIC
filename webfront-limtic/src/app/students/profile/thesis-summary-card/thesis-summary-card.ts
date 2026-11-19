import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Au-delà, le résumé dépasse six lignes dans la carte : il est replié. */
const PREVIEW_CHARS = 520;

@Component({
  selector: 'app-thesis-summary-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: { class: 'limtic-card', role: 'region', 'aria-labelledby': 'summary-title' },
  template: `
    <h2 class="limtic-card__title" id="summary-title">{{ isThesis() ? 'Résumé de la thèse' : 'Résumé du mémoire' }}</h2>
    <p class="limtic-card__sub">{{ isThesis() ? 'Présentation des travaux de recherche' : 'Présentation du mémoire de mastère' }}</p>
    @if (resume(); as text) {
      <p id="summary-text" class="text" [class.text--clamped]="long() && !expanded()">{{ text }}</p>
      @if (long()) {
        <button type="button" class="more" aria-controls="summary-text" [attr.aria-expanded]="expanded()"
                (click)="expanded.set(!expanded())">{{ expanded() ? 'Réduire' : 'Lire la suite' }}</button>
      }
    } @else {
      <p class="text text--empty">Le résumé n’a pas encore été publié.</p>
    }
    @if (keywords().length) {
      <ul class="keywords" aria-label="Mots-clés">
        @for (k of keywords(); track k) {
          <li><a class="keyword" routerLink="/publications" [queryParams]="{ q: k }">{{ k }}</a></li>
        }
      </ul>
    }
  `,
  styleUrl: './thesis-summary-card.css',
})
export class ThesisSummaryCard {
  readonly resume = input<string | null>(null);
  readonly keywords = input<string[]>([]);
  readonly isThesis = input(true);

  protected readonly expanded = signal(false);
  protected readonly long = computed(() => (this.resume()?.length ?? 0) > PREVIEW_CHARS);
}
