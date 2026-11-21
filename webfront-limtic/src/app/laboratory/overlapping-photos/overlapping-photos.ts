import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { LabPhoto } from '../../models/lab.model';

/**
 * Deux photos qui se chevauchent : une grande (coins 24 px) et une plus petite posée dessus,
 * cerclée de blanc et décalée vers l'extérieur. `side` place la petite photo à droite ou à gauche.
 */
@Component({
  selector: 'app-overlapping-photos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-mirrored]': 'side() === "left"', '[class.is-single]': '!small()' },
  template: `
    @if (large(); as l) {
      <img class="large" [src]="l.url" [alt]="l.alt" width="640" height="480" loading="lazy" decoding="async" />
    }
    @if (small(); as s) {
      <img class="small" [src]="s.url" [alt]="s.alt" width="320" height="360" loading="lazy" decoding="async" />
    }
  `,
  styles: `
    :host { position: relative; display: block; padding: 0 22% 14% 0; }
    :host(.is-mirrored) { padding: 0 0 14% 22%; }
    :host(.is-single) { padding: 0; }
    .large { display: block; width: 100%; aspect-ratio: 4 / 3; border-radius: var(--radius-lg); object-fit: cover; background: var(--limtic-bg); }
    .small {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 44%;
      aspect-ratio: 8 / 9;
      border: 8px solid var(--limtic-white);
      border-radius: var(--radius-lg);
      object-fit: cover;
      background: var(--limtic-bg);
      box-shadow: var(--shadow-soft);
    }
    :host(.is-mirrored) .small { right: auto; left: 0; }
    @media (max-width: 599px) { .small { border-width: 5px; } }
  `,
})
export class OverlappingPhotos {
  readonly photos = input.required<LabPhoto[]>();
  readonly side = input<'left' | 'right'>('right');
  protected readonly large = computed(() => this.photos()[0] ?? null);
  protected readonly small = computed(() => this.photos()[1] ?? null);
}
