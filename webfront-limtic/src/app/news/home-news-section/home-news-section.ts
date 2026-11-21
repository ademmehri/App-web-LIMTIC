import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { Icon } from '../../shared/icon/icon';
import { RevealDirective } from '../../shared/reveal.directive';
import { NewsService } from '../../services/news.service';
import { NewsSummary } from '../../models/news.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { NewsFeaturedCard } from '../news-featured-card/news-featured-card';
import { NewsCompactCard } from '../news-compact-card/news-compact-card';

/**
 * Accueil, juste avant « Derniers événements » : l'actualité à la une (sinon la plus récente)
 * et les trois suivantes. Masquée s'il n'y a aucune actualité publiée.
 */
@Component({
  selector: 'app-home-news-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, RevealDirective, NewsFeaturedCard, NewsCompactCard],
  template: `
    @if (visible()) {
      <section id="actualites" class="section" aria-labelledby="home-news-title">
        <div class="inner reveal--lg" appReveal>
          <header class="head">
            <div>
              <span class="limtic-eyebrow">Actualités</span>
              <h2 class="head__title" id="home-news-title">Les dernières nouvelles du laboratoire</h2>
            </div>
            <a class="head__link" routerLink="/actualites">Toutes les actualités <app-icon name="arrow" [size]="16" /></a>
          </header>

          @if (state().status === 'loading') {
            <div class="layout" aria-hidden="true">
              <span class="limtic-skeleton sk-main"></span>
              <div class="side">
                @for (i of [0, 1, 2]; track i) { <span class="limtic-skeleton sk-row"></span> }
              </div>
            </div>
          } @else if (main(); as m) {
            <div class="layout">
              <div class="main">
                <p class="label">À la une</p>
                <app-news-featured-card [news]="m" />
              </div>
              @if (others().length) {
                <div class="side">
                  <p class="label">À lire aussi</p>
                  <ul class="list">
                    @for (n of others(); track n.id) { <li><app-news-compact-card [news]="n" /></li> }
                  </ul>
                </div>
              }
            </div>
          }
        </div>
      </section>
    }
  `,
  styleUrl: './home-news-section.css',
})
export class HomeNewsSection {
  protected readonly state = toSignal(inject(NewsService).home().pipe(toLoadable()), {
    initialValue: LOADING as Loadable<NewsSummary[]>,
  });
  private readonly items = computed(() => dataOr(this.state(), [] as NewsSummary[]));
  protected readonly visible = computed(() => this.state().status === 'loading' || this.items().length > 0);
  protected readonly main = computed(() => this.items()[0] ?? null);
  protected readonly others = computed(() => this.items().slice(1, 4));
}
