import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { AxisSummary } from '../../models/axis.model';
import { AxisImage } from '../axis-image/axis-image';
import { leadRole, leadsLabel, statLine } from '../axis-labels';

/** Carte-image d'un axe : le bandeau sombre se déplie au survol ou au focus. */
@Component({
  selector: 'app-axis-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  host: { '[class.is-wide]': 'wide()' },
  template: `
    @let a = axis();
    <a class="card" [routerLink]="['/axes', a.slug]">
      <app-axis-image class="card__image" [src]="a.imagePrincipale?.url ?? null" [alt]="a.imagePrincipale?.alt ?? ''"
                      [label]="a.acronyme" [sizes]="wide() ? '(max-width: 639px) 100vw, 66vw' : '(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw'" />
      <span class="card__band">
        <span class="card__name">{{ a.nom }}</span>
        <span class="card__reveal">
          <span class="card__reveal-inner">
          <span class="card__desc">{{ a.description }}</span>
          @if (a.responsables.length) {
            <span class="card__meta">{{ role() }} : {{ leads() }}</span>
          }
          <span class="card__foot">
            <span class="card__meta">{{ stats() }}</span>
            <span class="card__arrow" aria-hidden="true"><app-icon name="arrow" [size]="18" /></span>
          </span>
          </span>
        </span>
      </span>
    </a>
  `,
  styleUrl: './axis-card.css',
})
export class AxisCard {
  readonly axis = input.required<AxisSummary>();
  /** Carte étendue sur deux colonnes : elle prend la hauteur de la rangée. */
  readonly wide = input(false);
  protected readonly leads = computed(() => leadsLabel(this.axis().responsables));
  protected readonly role = computed(() => leadRole(this.axis().responsables));
  protected readonly stats = computed(() => statLine(this.axis().compteurs));
}
