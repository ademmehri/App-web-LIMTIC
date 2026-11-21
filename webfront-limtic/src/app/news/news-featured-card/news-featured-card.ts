import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { NewsSummary } from '../../models/news.model';
import { authorLabel, displayDate, shortDate } from '../news-utils';

/** Actualité « À la une » de l'accueil : grande image 16:9, date et auteur, titre, chapeau, lien. */
@Component({
  selector: 'app-news-featured-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  template: `
    @let n = news();
    <article class="card">
      <div class="media">
        <app-axis-image [src]="n.image?.url ?? null" [alt]="n.image?.alt ?? ''" sizes="(max-width: 899px) 100vw, 60vw" />
        @if (n.categorie) { <span class="tag">{{ n.categorie.nom }}</span> }
      </div>
      <div class="body">
        <p class="meta">
          <time [attr.datetime]="iso()">{{ date() }}</time>
          @if (author()) { <span class="meta__sep" aria-hidden="true"></span><span>{{ author() }}</span> }
        </p>
        <h3 class="title"><a [routerLink]="['/actualites', n.slug]">{{ n.titre }}</a></h3>
        @if (n.chapeau) { <p class="lead">{{ n.chapeau }}</p> }
        <span class="more" aria-hidden="true">Lire la suite <app-icon name="arrow" [size]="16" /></span>
      </div>
    </article>
  `,
  styleUrl: './news-featured-card.css',
})
export class NewsFeaturedCard {
  readonly news = input.required<NewsSummary>();

  protected readonly iso = computed(() => displayDate(this.news()));
  protected readonly date = computed(() => shortDate(this.iso()));
  protected readonly author = computed(() => authorLabel(this.news().auteur));
}
