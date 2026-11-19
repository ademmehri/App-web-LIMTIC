import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon/icon';
import { AxesOverview } from '../../models/axis.model';

/**
 * Introduction des axes : titre, nombre d'axes en très grand, effectifs du laboratoire.
 * `compact` (accueil) : titre de section h2, chiffre réduit, lien vers /axes à la place des effectifs.
 */
@Component({
  selector: 'app-axes-intro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  host: { '[class.is-compact]': 'compact()' },
  template: `
    <div class="intro">
      <div class="intro__text">
        <span class="limtic-eyebrow">{{ eyebrow() }}</span>
        @if (compact()) {
          <h2 class="intro__title" [id]="headingId()">{{ heading() }}</h2>
        } @else {
          <h1 class="intro__title" [id]="headingId()">{{ heading() }}</h1>
        }
        <p class="intro__lead">{{ lead() }}</p>
      </div>
      <div class="intro__side">
        <p class="intro__figure">
          @if (data(); as d) {
            <span class="intro__number">{{ d.axes.length }}</span>
            <span class="intro__caption">{{ caption() }}</span>
          } @else {
            <span class="limtic-skeleton intro__skeleton" aria-hidden="true"></span>
          }
        </p>
        @if (compact()) {
          <a class="intro__link" routerLink="/axes">{{ linkLabel() }} <app-icon name="arrow" [size]="16" /></a>
        }
      </div>
    </div>
    @if (!compact()) {
      <dl class="figures">
        @for (f of figures(); track f.label) {
          <div class="figure">
            <dt>{{ f.label }}</dt>
            <dd>
              @if (f.value !== null) { {{ f.value }} }
              @else { <span class="limtic-skeleton figure__skeleton" aria-hidden="true"></span> }
            </dd>
          </div>
        }
      </dl>
    }
  `,
  styleUrl: './axes-intro.css',
})
export class AxesIntro {
  readonly data = input<AxesOverview | null>(null);
  readonly compact = input(false);
  readonly eyebrow = input('Recherche');
  readonly heading = input('Nos axes de recherche');
  readonly headingId = input('axes-title');
  readonly lead = input('Les travaux du LIMTIC s’organisent en axes thématiques. Chacun réunit enseignants-chercheurs, '
    + 'doctorants et mastériens autour de questions communes, de projets et de publications.');
  readonly linkLabel = input('Voir tous les axes');
  /** Légende du chiffre : [singulier, pluriel]. */
  readonly captions = input<[string, string]>(['axe de recherche', 'axes de recherche']);

  protected readonly caption = computed(() => {
    const n = this.data()?.axes.length ?? 0;
    return this.captions()[n > 1 ? 1 : 0];
  });

  protected readonly figures = computed(() => {
    const t = this.data()?.totaux;
    return [
      { label: 'Chercheurs', value: t?.chercheurs ?? null },
      { label: 'Doctorants', value: t?.doctorants ?? null },
      { label: 'Publications', value: t?.publications ?? null },
    ];
  });
}
