import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { RevealDirective } from '../../shared/reveal.directive';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { AxisSummary } from '../../models/axis.model';
import { AxisImage } from '../axis-image/axis-image';
import { countLabel, leadRole, leadsLabel, membersOf } from '../axis-labels';

/** Présentation d'un axe en deux colonnes ; `reversed` inverse texte et image (zigzag). */
@Component({
  selector: 'app-axis-zigzag-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, RevealDirective, ResearcherAvatar, AxisImage],
  host: { '[class.is-reversed]': 'reversed()', '[class.is-dark]': 'dark()' },
  template: `
    @let a = axis();
    <article class="row reveal--lg" appReveal [attr.aria-labelledby]="'zz-' + a.slug">
      <div class="row__text">
        @if (a.acronyme) { <span class="row__acronym">{{ a.acronyme }}</span> }
        <h3 class="row__title" [id]="'zz-' + a.slug">{{ a.nom }}</h3>
        <p class="row__desc">{{ a.description }}</p>
        <ul class="row__info">
          @if (a.responsables.length) {
            <li class="row__lead">
              <span class="row__avatars">
                @for (l of a.responsables; track l.slug) {
                  <app-researcher-avatar [prenom]="l.prenom" [nom]="l.nom" [photoUrl]="l.photoUrl" [size]="28" />
                }
              </span>
              <span>{{ role() }} : {{ leads() }}</span>
            </li>
          }
          <li class="row__stats">{{ members() }}@if (publications()) { · {{ publications() }} }</li>
        </ul>
        <a class="row__btn" [routerLink]="['/axes', a.slug]">
          Découvrir l’axe <app-icon name="arrow" [size]="16" />
          <span class="visually-hidden">: {{ a.nom }}</span>
        </a>
      </div>
      <div class="row__visual" aria-hidden="true">
        <span class="circle circle--main">
          <app-axis-image [src]="a.imagePrincipale?.url ?? null" [alt]="''" [label]="a.acronyme" [tone]="dark() ? 'dark' : 'light'"
                          sizes="(max-width: 899px) 80vw, 30vw" />
        </span>
        <span class="circle circle--small">
          <app-axis-image [src]="a.imageSecondaire?.url ?? null" [alt]="''" [tone]="dark() ? 'light' : 'dark'" sizes="12vw" />
        </span>
      </div>
    </article>
  `,
  styleUrl: './axis-zigzag-section.css',
})
export class AxisZigzagSection {
  readonly axis = input.required<AxisSummary>();
  readonly reversed = input(false);
  readonly dark = input(false);

  protected readonly leads = computed(() => leadsLabel(this.axis().responsables));
  protected readonly role = computed(() => leadRole(this.axis().responsables));
  protected readonly members = computed(() => countLabel(membersOf(this.axis().compteurs), 'membre', 'membres'));
  protected readonly publications = computed(() =>
    this.axis().compteurs.publications == null ? '' : countLabel(this.axis().compteurs.publications!, 'publication', 'publications'));
}
