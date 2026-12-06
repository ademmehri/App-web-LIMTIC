import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, afterNextRender, computed,
  inject, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { map, switchMap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { ResearcherService } from '../../services/researcher.service';
import { ResearcherSummary } from '../../models/researcher.model';
import { ResearcherCard } from '../researcher-card/researcher-card';
import { AxisOption, ResearcherFilters } from '../researcher-filters/researcher-filters';
import { LOADING, Loadable, dataOr, toLoadable } from '../loadable';
import { gradeLabel, plural } from '../researcher-labels';
import {
  DEFAULT_FILTERS, ResearcherFilterState, STATUS_OPTIONS, applyFilters, filterWithoutAxes, parseFilters,
  toQueryParams,
} from '../researcher-filter-state';
import { ExpertFinder } from '../expert-finder/expert-finder';

interface ActiveTag {
  id: string;
  label: string;
  remove: Partial<ResearcherFilterState>;
}

@Component({
  selector: 'app-researchers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Navbar, SiteFooter, Icon, ResearcherCard, ResearcherFilters, ExpertFinder],
  templateUrl: './researchers-page.html',
  styleUrls: ['./researchers-page.css', './researchers-page-states.css'],
})
export class ResearchersPage {
  private readonly service = inject(ResearcherService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly sentinel = viewChild<ElementRef<HTMLElement>>('stickySentinel');
  private readonly filtersEl = viewChild(ResearcherFilters, { read: ElementRef });

  protected readonly skeletons = [0, 1, 2, 3];
  protected readonly stuck = signal(false);

  private readonly reload = signal(0);
  protected readonly state = toSignal(
    toObservable(this.reload).pipe(switchMap(() => this.service.list().pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ResearcherSummary[]> },
  );

  protected readonly filters = toSignal(
    this.route.queryParamMap.pipe(map(parseFilters)),
    { initialValue: DEFAULT_FILTERS },
  );

  private readonly all = computed(() => dataOr(this.state(), [] as ResearcherSummary[]));
  protected readonly results = computed(() => applyFilters(this.all(), this.filters()));

  /** Axes présents dans les données, avec l'effectif compatible avec les autres filtres. */
  protected readonly axisOptions = computed<AxisOption[]>(() => {
    const names = new Map<string, string>();
    for (const r of this.all()) for (const a of r.axes) names.set(a.slug, a.nom);
    const pool = filterWithoutAxes(this.all(), this.filters());
    return [...names.entries()].map(([slug, nom]) => ({
      slug, nom, count: pool.filter(r => r.axes.some(a => a.slug === slug)).length,
    }));
  });

  protected readonly resultLabel = computed(() =>
    plural(this.results().length, 'chercheur', 'chercheurs'));

  protected readonly tags = computed<ActiveTag[]>(() => {
    const f = this.filters();
    const axisName = new Map(this.axisOptions().map(a => [a.slug, a.nom]));
    const tags: ActiveTag[] = [];
    if (f.q.trim()) tags.push({ id: 'q', label: `« ${f.q.trim()} »`, remove: { q: '' } });
    for (const slug of f.axes) {
      tags.push({ id: 'axe-' + slug, label: axisName.get(slug) ?? slug, remove: { axes: f.axes.filter(a => a !== slug) } });
    }
    for (const g of f.grades) {
      tags.push({ id: 'grade-' + g, label: gradeLabel(g), remove: { grades: f.grades.filter(x => x !== g) } });
    }
    if (f.statut !== 'actifs') {
      const label = STATUS_OPTIONS.find(o => o.value === f.statut)!.label;
      tags.push({ id: 'statut', label: f.statut === 'tous' ? 'Tous les statuts' : label, remove: { statut: 'actifs' } });
    }
    return tags;
  });

  constructor() {
    inject(Title).setTitle('Nos chercheurs — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Enseignants-chercheurs et chercheurs du LIMTIC (ISI, Université de Tunis El Manar) : '
        + 'intelligence artificielle, science des données et modélisation des systèmes d’information.',
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(() => this.observeSticky(destroyRef));
  }

  protected update(change: Partial<ResearcherFilterState>): void {
    const next = { ...this.filters(), ...change };
    const onlyText = Object.keys(change).length === 1 && 'q' in change;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams(next),
      // la frappe remplace l'entrée d'historique ; les autres filtres en créent une
      replaceUrl: onlyText && !!this.filters().q && !!next.q,
      preserveFragment: false,
    });
  }

  protected resetFilters(): void {
    this.update({ ...DEFAULT_FILTERS, tri: this.filters().tri });
  }

  protected retry(): void {
    this.reload.update(n => n + 1);
  }

  /** Bordure basse de la barre de filtres uniquement quand elle est collée. */
  private observeSticky(destroyRef: DestroyRef): void {
    const sentinel = this.sentinel()?.nativeElement;
    const bar = this.filtersEl()?.nativeElement as HTMLElement | undefined;
    if (!this.isBrowser || !sentinel || !bar || typeof IntersectionObserver === 'undefined') return;
    const top = parseFloat(getComputedStyle(bar).top) || 0;
    const io = new IntersectionObserver(
      ([entry]) => this.stuck.set(!entry.isIntersecting && entry.boundingClientRect.top < top + 1),
      { rootMargin: `-${top + 1}px 0px 0px 0px` },
    );
    io.observe(sentinel);
    destroyRef.onDestroy(() => io.disconnect());
  }
}
