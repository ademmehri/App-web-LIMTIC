import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { AxisGalleryItem } from '../../models/axis.model';
import { AxisImage } from '../axis-image/axis-image';

/** Carrousel « En images » : navigation manuelle uniquement (flèches, indicateurs, clavier). */
@Component({
  selector: 'app-axis-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, AxisImage],
  templateUrl: './axis-gallery.html',
  styleUrl: './axis-gallery.css',
  host: { role: 'region', 'aria-labelledby': 'gallery-title', '[class.is-embedded]': 'embedded()' },
})
export class AxisGallery {
  readonly items = input.required<AxisGalleryItem[]>();
  readonly heading = input('En images');
  /** Intégré dans une autre section : sans marges propres. */
  readonly embedded = input(false);

  protected readonly index = signal(0);
  protected readonly sorted = computed(() => [...this.items()].sort((a, b) => a.ordre - b.ordre));
  protected readonly current = computed(() => this.sorted()[this.index()]);

  protected go(i: number): void {
    const n = this.sorted().length;
    this.index.set((i + n) % n);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') this.go(this.index() + 1);
    else if (event.key === 'ArrowLeft') this.go(this.index() - 1);
    else return;
    event.preventDefault();
  }
}
