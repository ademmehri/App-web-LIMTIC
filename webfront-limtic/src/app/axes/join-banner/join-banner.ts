import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { CONTACT_LINK } from '../../data/site-links';
import { AxisPhoto } from '../../models/axis.model';
import { AxisImage } from '../axis-image/axis-image';

/** Bandeau final « Rejoindre le LIMTIC ». */
@Component({
  selector: 'app-join-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  template: `
    <section class="banner" aria-labelledby="join-title">
      <div class="banner__text">
        <h2 class="banner__title" id="join-title">Rejoindre le LIMTIC</h2>
        <p class="banner__lead">
          Le laboratoire accueille des doctorants et des mastériens dans chacun de ses axes, et développe des
          collaborations avec des équipes universitaires et des partenaires socio-économiques.
        </p>
        <a class="banner__btn" [routerLink]="contact.path" [fragment]="contact.fragment"
           [queryParams]="{ sujet: 'these' }">
          Nous contacter <app-icon name="arrow" [size]="16" />
        </a>
      </div>
      <span class="banner__visual" aria-hidden="true">
        <app-axis-image [src]="image()?.url ?? null" alt="" sizes="20vw" />
      </span>
    </section>
  `,
  styleUrl: './join-banner.css',
})
export class JoinBanner {
  readonly image = input<AxisPhoto | null>(null);
  protected readonly contact = CONTACT_LINK;
}
