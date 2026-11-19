import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { CONTACT_LINK } from '../../data/site-links';
import { AxisDetail } from '../../models/axis.model';
import { AxisImage } from '../axis-image/axis-image';

/** Rejoindre l'axe : thèse, mastère, stage ou collaboration (contact au sujet prérempli). */
@Component({
  selector: 'app-axis-join',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  template: `
    <div class="inner">
      <h2 class="title" id="join-title">Rejoindre l’axe</h2>
      <ul class="cards">
        @for (c of cards(); track c.id) {
          <li class="card" [class]="'card--' + c.id">
            <app-axis-image class="card__image" [src]="c.image" alt="" tone="dark" sizes="(max-width: 767px) 100vw, 50vw" />
            <div class="card__body">
              <h3 class="card__title">{{ c.title }}</h3>
              <p class="card__text">{{ c.text }}</p>
              <a class="card__btn" [routerLink]="contact.path" [fragment]="contact.fragment" [queryParams]="{ sujet: c.subject, axe: axis().slug }">
                En savoir plus <app-icon name="arrow" [size]="16" />
                <span class="visually-hidden"> : {{ c.title }}</span>
              </a>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
  styleUrl: './axis-join.css',
  host: { role: 'region', 'aria-labelledby': 'join-title' },
})
export class AxisJoin {
  readonly axis = input.required<AxisDetail>();
  protected readonly contact = CONTACT_LINK;

  protected readonly cards = computed(() => {
    const a = this.axis();
    return [
      { id: 'these', title: 'Thèse de doctorat', image: a.imagePrincipale?.url ?? null, subject: 'these',
        text: 'Préparer un doctorat au sein de l’axe, sous la direction de l’un de ses enseignants-chercheurs.' },
      { id: 'mastere', title: 'Mastère de recherche', image: a.imageSecondaire?.url ?? null, subject: 'mastere',
        text: 'Réaliser son mémoire de mastère sur un sujet proposé par l’axe.' },
      { id: 'stage', title: 'Stage ou collaboration', image: a.galerie[0]?.url ?? null, subject: 'collaboration',
        text: 'Proposer un stage, un projet commun ou un partenariat de recherche.' },
    ];
  });
}
