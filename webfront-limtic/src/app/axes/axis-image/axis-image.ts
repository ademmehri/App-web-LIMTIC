import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { IMAGE_LOADER, ImageLoaderConfig, NgOptimizedImage } from '@angular/common';
import { Icon } from '../../shared/icon/icon';

const HAS_EXTENSION = /\.(webp|jpe?g|png|avif)(\?.*)?$/i;
/** Adresse servie telle quelle : serveur (http/https), aperçu d'un fichier choisi (blob:) ou image intégrée (data:). */
const DIRECT = /^(https?|blob|data):/;

/**
 * Images d'axe en deux tailles : `assets/images/axes/{nom}` donne
 * `{nom}-800.webp` et `{nom}-1600.webp`. Une URL complète (administration, aperçu `blob:`) est servie telle quelle.
 */
export function axisImageLoader({ src, width }: ImageLoaderConfig): string {
  if (HAS_EXTENSION.test(src) || DIRECT.test(src)) return src;
  return `${src}-${width && width <= 800 ? 800 : 1600}.webp`;
}

/**
 * Image plein cadre d'un axe. Sans image (ou si elle ne se charge pas), affiche
 * un emplacement sobre aux couleurs du laboratoire : aucune image n'est inventée.
 */
@Component({
  selector: 'app-axis-image',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  providers: [{ provide: IMAGE_LOADER, useValue: axisImageLoader }],
  host: { '[class.is-empty]': '!showImage()', '[class.is-dark]': 'tone() === "dark"', '[class.is-contain]': 'fit() === "contain"' },
  template: `
    @if (showImage()) {
      <img [ngSrc]="src()!" fill [alt]="alt()" [priority]="priority()" [sizes]="sizes()"
           [disableOptimizedSrcset]="fixed()" (error)="failed.set(true)" />
    } @else {
      <span class="placeholder" aria-hidden="true">
        <app-icon name="layers" [size]="28" />
        @if (label()) { <span class="placeholder__label">{{ label() }}</span> }
      </span>
    }
  `,
  styleUrl: './axis-image.css',
})
export class AxisImage {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  readonly priority = input(false);
  readonly sizes = input('100vw');
  /** Texte discret de l'emplacement vide (acronyme de l'axe). */
  readonly label = input<string | null>(null);
  readonly tone = input<'light' | 'dark'>('light');
  /** « contain » : image entière, sans recadrage (visionneuse). */
  readonly fit = input<'cover' | 'contain'>('cover');

  protected readonly failed = signal(false);
  protected readonly showImage = computed(() => !!this.src() && !this.failed());
  protected readonly fixed = computed(() => {
    const s = this.src() ?? '';
    return HAS_EXTENSION.test(s) || DIRECT.test(s);
  });
}
