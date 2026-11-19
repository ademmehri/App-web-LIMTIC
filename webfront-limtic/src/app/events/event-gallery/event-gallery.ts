import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { AxisGallery } from '../../axes/axis-gallery/axis-gallery';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { Lightbox } from '../../shared/lightbox/lightbox';
import { AxisGalleryItem } from '../../models/axis.model';

/** Galerie d'un événement : carrousel des axes, grille de miniatures et visionneuse plein écran. */
@Component({
  selector: 'app-event-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AxisGallery, AxisImage, Lightbox],
  template: `
    <app-axis-gallery heading="Galerie photos" [embedded]="true" [items]="sorted()" />
    <ul class="thumbs" aria-label="Toutes les photos">
      @for (p of sorted(); track p.id; let i = $index) {
        <li>
          <button type="button" class="thumb" [attr.aria-label]="'Agrandir la photo ' + (i + 1) + ' : ' + p.titre" (click)="open.set(i)">
            <app-axis-image [src]="p.url" [alt]="''" sizes="(max-width: 639px) 33vw, 15vw" />
          </button>
        </li>
      }
    </ul>
    @if (open() !== null) {
      <app-lightbox [items]="sorted()" [start]="open()!" (closed)="open.set(null)" />
    }
  `,
  styles: `
    :host { display: block; }
    .thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; margin: 16px 0 0; padding: 0; list-style: none; }
    .thumb { position: relative; display: block; width: 100%; aspect-ratio: 1; padding: 0; overflow: hidden; border: 0; border-radius: 12px; cursor: zoom-in; }
    .thumb app-axis-image { transition: transform 0.25s ease; }
    .thumb:hover app-axis-image { transform: scale(1.05); }
    .thumb:focus-visible { outline-offset: 3px; }
  `,
})
export class EventGallery {
  readonly items = input.required<AxisGalleryItem[]>();
  protected readonly sorted = computed(() => [...this.items()].sort((a, b) => a.ordre - b.ordre));
  protected readonly open = signal<number | null>(null);
}
