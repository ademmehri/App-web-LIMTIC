import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LabSection } from '../../models/lab.model';
import { Icon } from '../../shared/icon/icon';
import { OverlappingPhotos } from '../overlapping-photos/overlapping-photos';

/**
 * Section « Mission / Vision / Histoire » : photos d'un côté, titre, paragraphe et points clés
 * (coche verte) de l'autre. `reverse` met les photos à droite. Contenu supplémentaire projeté sous le texte.
 */
@Component({
  selector: 'app-about-zigzag-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, OverlappingPhotos],
  host: { '[class.is-reversed]': 'reverse()', '[class.has-photos]': 'section().photos.length > 0' },
  template: `
    @let s = section();
    @if (s.photos.length) {
      <app-overlapping-photos class="photos" [photos]="s.photos" [side]="reverse() ? 'left' : 'right'" />
    }
    <div class="body">
      <h2 class="title" [id]="headingId()">{{ s.titre }}</h2>
      @if (s.texte) { <p class="text">{{ s.texte }}</p> }
      @if (points().length) {
        <ul class="points">
          @for (p of points(); track $index) { <li><span class="check" aria-hidden="true"><app-icon name="check" [size]="14" /></span>{{ p }}</li> }
        </ul>
      }
      <ng-content />
      @if (link(); as l) { <a class="link" [routerLink]="l.path">{{ l.label }} <app-icon name="arrow" [size]="16" /></a> }
    </div>
  `,
  styleUrl: './about-zigzag-section.css',
})
export class AboutZigzagSection {
  readonly section = input.required<LabSection>();
  readonly headingId = input.required<string>();
  readonly reverse = input(false);
  readonly link = input<{ path: string; label: string } | null>(null);
  protected readonly points = computed(() => this.section().points.filter(p => p.trim()).slice(0, 4));
}
