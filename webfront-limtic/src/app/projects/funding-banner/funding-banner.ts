import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { EU_EMBLEM, programmeLogo } from '../funding';

/**
 * Mention de financement d'un programme européen (obligation de visibilité) : logo du
 * programme et emblème de l'UE (fichiers fournis par l'équipe), avec la mention en clair.
 */
@Component({
  selector: 'app-funding-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="banner" aria-label="Financement">
      @if (logos().length) {
        <div class="banner__logos">
          @for (l of logos(); track l.src) {
            <img [src]="l.src" [alt]="l.alt" height="48" loading="lazy" (error)="hide(l.src)" />
          }
        </div>
      }
      @if (!logos().length) { <span class="banner__mark" aria-hidden="true">UE</span> }
      <p class="banner__text">
        Ce projet fait partie du programme <strong>{{ programme() }}</strong>, soutenu par l’Union européenne.
        @if (reference()) { <span class="banner__ref">Convention n° {{ reference() }}</span> }
      </p>
    </aside>
  `,
  styleUrl: './funding-banner.css',
})
export class FundingBanner {
  readonly programme = input.required<string>();
  readonly reference = input<string | null>(null);

  private readonly failed = signal<ReadonlySet<string>>(new Set());
  protected readonly logos = computed(() => {
    const own = programmeLogo(this.programme());
    return [own, EU_EMBLEM].filter((l): l is { src: string; alt: string } => !!l && !this.failed().has(l.src));
  });

  protected hide(src: string): void {
    this.failed.update(s => new Set([...s, src]));
  }
}
