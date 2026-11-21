import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AxisImage } from '../../axes/axis-image/axis-image';
import { NewsSummary } from '../../models/news.model';
import { displayDate, shortDate } from '../news-utils';

/** Actualité en ligne : miniature carrée, titre (3 lignes), date et catégorie. « À lire aussi » de l'accueil. */
@Component({
  selector: 'app-news-compact-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AxisImage],
  template: `
    @let n = news();
    <article class="row">
      <div class="thumb"><app-axis-image [src]="n.image?.url ?? null" [alt]="n.image?.alt ?? ''" sizes="12vw" /></div>
      <div class="body">
        <h3 class="title"><a [routerLink]="['/actualites', n.slug]">{{ n.titre }}</a></h3>
        <p class="meta">
          <time [attr.datetime]="iso()">{{ date() }}</time>
          @if (n.categorie) { <span class="meta__sep" aria-hidden="true"></span><span class="meta__cat">{{ n.categorie.nom }}</span> }
        </p>
      </div>
    </article>
  `,
  styleUrl: './news-compact-card.css',
})
export class NewsCompactCard {
  readonly news = input.required<NewsSummary>();

  protected readonly iso = computed(() => displayDate(this.news()));
  protected readonly date = computed(() => shortDate(this.iso()));
}
