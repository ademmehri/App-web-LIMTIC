import { ChangeDetectionStrategy, Component, DOCUMENT, PLATFORM_ID, computed, inject, linkedSignal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { FilterMenu, MenuOption } from '../../students/filter-menu/filter-menu';
import { NewsService } from '../../services/news.service';
import { NewsCategory, NewsPage as Page, NewsQuery } from '../../models/news.model';
import { NewsCard } from '../news-card/news-card';
import { NewsCategoryBar } from '../news-category-bar/news-category-bar';
import { NewsPagination } from '../news-pagination/news-pagination';
import { DEFAULT_NEWS_QUERY, parseNewsQuery, toNewsParams } from '../news-filter-state';
import { PAGE_SIZE } from '../news-utils';

type ListState = { status: 'loading' } | { status: 'error' } | ({ status: 'ok' } & Page);

/** Actualités du laboratoire (/actualites) : catégories, recherche, axe, année, grille paginée. */
@Component({
  selector: 'app-news-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Navbar, SiteFooter, FilterMenu, NewsCard, NewsCategoryBar, NewsPagination],
  templateUrl: './news-page.html',
  styleUrl: './news-page.css',
})
export class NewsPage {
  private readonly service = inject(NewsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly size = PAGE_SIZE;
  protected readonly skeletons = [0, 1, 2, 3, 4, 5];

  protected readonly query = toSignal(this.route.queryParamMap.pipe(map(parseNewsQuery)), {
    initialValue: parseNewsQuery(this.route.snapshot.queryParamMap),
  });

  protected readonly state = toSignal(
    toObservable(this.query).pipe(
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      switchMap(q => this.service.list(q).pipe(
        map(p => ({ status: 'ok', ...p }) as ListState),
        catchError(() => of({ status: 'error' } as ListState)),
        startWith({ status: 'loading' } as ListState),
      )),
    ),
    { initialValue: { status: 'loading' } as ListState },
  );

  /** Catégories : facettes de la réponse, sinon la liste administrable. */
  private readonly allCategories = toSignal(this.service.categories().pipe(catchError(() => of([] as NewsCategory[]))), {
    initialValue: [] as NewsCategory[],
  });
  /** Facettes de la dernière réponse, conservées pendant le chargement suivant. */
  private readonly facets = linkedSignal<ListState, Page['facettes'] | null>({
    source: this.state,
    computation: (s, prev) => (s.status === 'ok' ? s.facettes : prev?.value ?? null),
  });
  protected readonly categories = computed(() => this.facets()?.categories.length ? this.facets()!.categories : this.allCategories());
  protected readonly axes = computed<MenuOption[]>(() => (this.facets()?.axes ?? []).map(a => ({ value: a.slug, label: a.nom })));
  protected readonly years = computed<MenuOption[]>(() => (this.facets()?.annees ?? []).map(y => ({ value: String(y), label: String(y) })));

  protected readonly items = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.items : [];
  });
  protected readonly total = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.total : 0;
  });
  protected readonly filtered = computed(() => {
    const q = this.query();
    return !!(q.categorie || q.axe || q.annee || q.q.trim());
  });
  protected readonly resultLabel = computed(() => {
    const n = this.total();
    return `${n} actualité${n > 1 ? 's' : ''}`;
  });

  constructor() {
    inject(Title).setTitle('Actualités — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Actualités du LIMTIC : publications acceptées, distinctions, soutenances, nouveaux projets, partenariats et vie du laboratoire.',
    });
  }

  protected update(change: Partial<NewsQuery>): void {
    const current = this.query();
    const next = { ...current, page: 1, ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toNewsParams(next),
      replaceUrl: Object.keys(change).length === 1 && 'q' in change && !!current.q && !!next.q,
    });
  }

  protected goTo(page: number): void {
    this.update({ page });
    if (this.isBrowser) {
      const top = this.doc.getElementById('news-results');
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      top?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  }

  protected reset(): void {
    this.update({ ...DEFAULT_NEWS_QUERY });
  }
}
