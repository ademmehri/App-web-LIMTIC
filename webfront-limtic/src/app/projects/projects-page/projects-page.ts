import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, map, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { Icon } from '../../shared/icon/icon';
import { ProjectService } from '../../services/project.service';
import { ProjectFacets, ResearchProject } from '../../models/project.model';
import { ProjectCard } from '../project-card/project-card';
import { ProjectsFilters } from '../projects-filters/projects-filters';
import { ProjectsTable } from '../projects-table/projects-table';
import { TYPE_LABEL } from '../project-utils';
import {
  DEFAULT_FILTERS, FILTER_KEYS, PERIODS, ProjectFilters, parseProjectFilters, toProjectParams,
} from '../project-filter-state';

type View = 'grille' | 'liste';
const NO_FACETS: ProjectFacets = { programmes: [], pays: [], annees: [], axes: [] };

/** Projets de recherche (/projets) : filtres dans l'URL, grille ou liste, « Afficher plus ». */
@Component({
  selector: 'app-projects-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Navbar, FooterComponent, Icon, ProjectCard, ProjectsFilters, ProjectsTable],
  templateUrl: './projects-page.html',
  styleUrls: ['./projects-page.css', './projects-page-results.css'],
})
export class ProjectsPage {
  private readonly service = inject(ProjectService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly now = new Date();
  protected readonly periods = PERIODS;

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(parseProjectFilters)), {
    initialValue: parseProjectFilters(this.route.snapshot.queryParamMap),
  });
  protected readonly view = toSignal(
    this.route.queryParamMap.pipe(map(p => (p.get('affichage') === 'liste' ? 'liste' : 'grille') as View)),
    { initialValue: 'grille' as View },
  );

  /** Les résultats précédents restent affichés (atténués) pendant le chargement des suivants. */
  protected readonly status = signal<'loading' | 'ok' | 'error'>('loading');
  protected readonly items = signal<ResearchProject[]>([]);
  protected readonly total = signal(0);
  protected readonly facets = signal<ProjectFacets>(NO_FACETS);
  protected readonly loadingMore = signal(false);
  private page = 1;

  protected readonly firstLoad = computed(() => this.status() === 'loading' && !this.items().length);
  protected readonly remaining = computed(() => this.total() - this.items().length);
  protected readonly resultLabel = computed(() => `${this.total()} projet${this.total() > 1 ? 's' : ''}`);

  protected readonly tags = computed(() => {
    const f = this.filters();
    const tags: { id: string; label: string; remove: Partial<ProjectFilters> }[] = [];
    if (f.type) tags.push({ id: 'type', label: TYPE_LABEL[f.type], remove: { type: '' } });
    if (f.programme) tags.push({ id: 'programme', label: f.programme, remove: { programme: '' } });
    if (f.axe) tags.push({ id: 'axe', label: this.facets().axes.find(a => a.slug === f.axe)?.nom ?? f.axe, remove: { axe: '' } });
    if (f.annee) tags.push({ id: 'annee', label: `Débuté en ${f.annee}`, remove: { annee: '' } });
    if (f.pays) tags.push({ id: 'pays', label: f.pays, remove: { pays: '' } });
    if (f.q.trim()) tags.push({ id: 'q', label: `« ${f.q.trim()} »`, remove: { q: '' } });
    return tags;
  });

  protected readonly emptyText = computed(() => {
    const f = this.filters();
    const filtered = this.tags().length > 0;
    if (filtered) return 'Aucun projet ne correspond à ces critères.';
    return f.statut === 'a-venir' ? 'Aucun projet à venir pour le moment.'
      : f.statut === 'en-cours' ? 'Aucun projet en cours pour le moment.'
        : f.statut === 'termines' ? 'Aucun projet terminé n’est encore référencé.'
          : 'Aucun projet n’est encore référencé.';
  });

  constructor() {
    inject(Title).setTitle('Projets de recherche — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Projets de recherche du LIMTIC : programmes européens, coopérations bilatérales, projets nationaux et partenariats industriels.',
    });

    toObservable(this.filters).pipe(
      switchMap(f => this.load(f)),
      takeUntilDestroyed(),
    ).subscribe();
  }

  /** Première page ; une erreur n'interrompt pas les changements de filtre suivants. */
  private load(f: ProjectFilters) {
    this.status.set('loading');
    this.page = 1;
    return this.service.list({ ...f, page: 1 }).pipe(
      tap(p => {
        this.items.set(p.items);
        this.total.set(p.total);
        this.facets.set(p.facettes);
        this.status.set('ok');
      }),
      catchError(() => {
        this.items.set([]);
        this.status.set('error');
        return EMPTY;
      }),
    );
  }

  protected update(change: Partial<ProjectFilters>): void {
    const current = this.filters();
    const next = { ...current, ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...toProjectParams(next), affichage: this.view() === 'liste' ? 'liste' : null },
      replaceUrl: Object.keys(change).length === 1 && 'q' in change && !!current.q && !!next.q,
    });
  }

  protected setView(v: View): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { affichage: v === 'liste' ? 'liste' : null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected reset(): void {
    this.update({ ...Object.fromEntries(FILTER_KEYS.map(k => [k, ''])), q: '' });
  }

  protected resetAll(): void {
    this.update({ ...DEFAULT_FILTERS });
  }

  protected retry(): void {
    this.load(this.filters()).subscribe();
  }

  protected showMore(): void {
    const page = this.page + 1;
    this.loadingMore.set(true);
    this.service.list({ ...this.filters(), page }).subscribe({
      next: p => {
        this.items.update(l => [...l, ...p.items]);
        this.page = page;
        this.loadingMore.set(false);
      },
      error: () => this.loadingMore.set(false),
    });
  }
}
