import {
  ChangeDetectionStrategy, Component, DOCUMENT, Injector, PLATFORM_ID, afterNextRender, computed, inject, signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../navbar/navbar';
import { FooterComponent } from '../footer/footer';
import { PublicationResponse } from '../models/publication.model';
import { ResearcherService } from '../services/researcher.service';
import { RecommandationService } from '../services/recommandationservice';
import { PublicationSearchService, SearchResult } from '../services/publication-search.service';
import { LOADING, Loadable, toLoadable } from '../researchers/loadable';
import { AuthorIndex } from './author-match';
import { CiteDialog } from './cite-dialog/cite-dialog';
import { PublicationsSearchHome } from './publications-search-home/publications-search-home';
import { RecommendationsStore } from './recommendations-store';
import { SearchAside } from './search-aside/search-aside';
import { SearchBar } from './search-bar/search-bar';
import { SearchFilters } from './search-filters/search-filters';
import { SearchResults } from './search-results/search-results';
import {
  DEFAULT_SEARCH, LANG_OPTIONS, MODE_OPTIONS, SearchLang, SearchMode, SearchState, activeFilters, hasSearch,
  parseSearch, toSearchParams,
} from './search-state';
import { closestQuery } from './spelling';

/**
 * Page Publications, sur le modèle de Google Scholar :
 * - sans requête : accueil de recherche (barre centrale, raccourcis,
 *   dernières publications, recommandations) ;
 * - avec requête ou filtre : résultats sur 3 colonnes.
 * Tout l'état de la recherche est dans l'URL.
 */
@Component({
  selector: 'app-publications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Navbar, FooterComponent, SearchBar, PublicationsSearchHome, SearchFilters, SearchResults, SearchAside, CiteDialog,
  ],
  providers: [RecommendationsStore],
  templateUrl: './publications.html',
  styleUrls: ['./publications.css', './publications-layout.css'],
})
export class Publications {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly search = inject(PublicationSearchService);
  private readonly researchers = inject(ResearcherService);
  private readonly recommendations = inject(RecommandationService);
  protected readonly store = inject(RecommendationsStore);
  private readonly doc = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly langOptions = LANG_OPTIONS;
  protected readonly modeOptions = MODE_OPTIONS;

  // ── État (URL) ─────────────────────────────────────────────────────
  protected readonly state = toSignal(
    this.route.queryParamMap.pipe(map(parseSearch), tap(s => this.setTitle(s))),
    { initialValue: DEFAULT_SEARCH },
  );
  protected readonly isResults = computed(() => hasSearch(this.state()));
  protected readonly filterCount = computed(() => activeFilters(this.state()));
  protected readonly selectedAxes = computed(() => (this.state().axe ? this.state().axe.split(',') : []));

  /** Options choisies sur l'accueil, appliquées à la prochaine recherche. */
  protected readonly homeLang = signal<SearchLang>('');
  protected readonly homeMode = signal<SearchMode>('mots');

  protected readonly filtersOpen = signal(false);
  protected readonly citing = signal<PublicationResponse | null>(null);

  // ── Données ────────────────────────────────────────────────────────
  protected readonly authors = toSignal(
    this.researchers.list().pipe(map(list => new AuthorIndex(list)), catchError(() => of(null))),
    { initialValue: null },
  );
  protected readonly axes = toSignal(
    this.recommendations.listerDomaines().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected readonly latest = toSignal(this.search.latest(4).pipe(toLoadable()), {
    initialValue: LOADING as Loadable<PublicationResponse[]>,
  });
  private readonly allPublications = toSignal(this.search.all().pipe(catchError(() => of([] as PublicationResponse[]))), {
    initialValue: [] as PublicationResponse[],
  });
  protected readonly recent = computed(() => this.latestFrom(this.allPublications(), 5));
  protected readonly hasTypes = computed(() => this.allPublications().some(p => !!p.type));

  private readonly reload = signal(0);
  /** La recherche ne dépend pas de la page : changer de page ne relance pas d'appel. */
  private readonly searchKey = computed(() => {
    const s = this.state();
    return { key: JSON.stringify({ ...s, page: 0 }), state: s, reload: this.reload(), active: this.isResults() };
  });
  protected readonly result = toSignal(
    toObservable(this.searchKey).pipe(
      distinctUntilChanged((a, b) => a.key === b.key && a.reload === b.reload && a.active === b.active),
      switchMap(k => (k.active ? this.search.search(k.state).pipe(toLoadable()) : of(LOADING as Loadable<SearchResult>))),
    ),
    { initialValue: LOADING as Loadable<SearchResult> },
  );
  protected readonly hits = computed(() => {
    const r = this.result();
    return r.status === 'ok' ? r.data.hits : [];
  });
  protected readonly facets = computed(() => {
    const r = this.result();
    return r.status === 'ok' ? r.data.facets : null;
  });
  protected readonly total = computed(() => (this.result().status === 'ok' ? this.hits().length : null));
  protected readonly spelling = computed(() => {
    const q = this.state().q.trim();
    if (!q || this.result().status !== 'ok' || this.hits().length) return null;
    return closestQuery(q, this.allPublications());
  });

  // ── Actions ────────────────────────────────────────────────────────
  protected onSearch(q: string): void {
    if (!q && !this.isResults()) return;
    const base = this.isResults()
      ? { ...this.state(), q, page: 1 }
      : { ...DEFAULT_SEARCH, q, mode: this.homeMode(), langue: this.homeLang() };
    this.navigate({ ...base, tout: !q });
  }

  protected update(change: Partial<SearchState>): void {
    this.navigate({ ...this.state(), ...change });
  }

  protected resetFilters(): void {
    const s = this.state();
    this.navigate({ ...DEFAULT_SEARCH, q: s.q, mode: s.mode, tri: s.tri, tout: true });
  }

  protected showAll(): void {
    this.navigate({ ...DEFAULT_SEARCH, tri: 'recent', tout: true });
  }

  protected applyShortcut(change: Partial<SearchState>): void {
    this.navigate({ ...DEFAULT_SEARCH, ...change });
  }

  protected searchSimilar(pub: PublicationResponse): void {
    this.navigate({ ...DEFAULT_SEARCH, q: pub.titre, mode: 'sens' });
  }

  protected addAxis(id: string): void {
    const axes = [...this.selectedAxes(), id];
    this.update({ axe: axes.join(','), page: 1 });
  }

  protected retry(): void {
    this.reload.update(n => n + 1);
  }

  private navigate(next: SearchState): void {
    const go = () => this.router.navigate([], { relativeTo: this.route, queryParams: toSearchParams(next) });
    const switching = hasSearch(next) !== this.isResults();
    const reduced = this.isBrowser && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!switching || !this.isBrowser || reduced || !this.doc.startViewTransition) {
      go();
      return;
    }
    // Passage accueil ↔ résultats : la barre de recherche glisse vers sa nouvelle place
    this.doc.startViewTransition(() => go().then(() => new Promise<void>(resolve =>
      afterNextRender(() => resolve(), { injector: this.injector }))));
  }

  private latestFrom(list: PublicationResponse[], count: number): PublicationResponse[] {
    return [...list]
      .sort((a, b) => (b.anneePublication - a.anneePublication) || (b.dateCreation ?? '').localeCompare(a.dateCreation ?? ''))
      .slice(0, count);
  }

  private setTitle(s: SearchState): void {
    const q = s.q.trim();
    this.title.setTitle(q ? `« ${q} » — Publications du LIMTIC` : 'Publications du LIMTIC');
  }
}
