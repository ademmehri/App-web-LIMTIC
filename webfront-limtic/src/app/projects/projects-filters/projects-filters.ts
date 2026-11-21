import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output,
  signal, viewChild,
} from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { FilterMenu, MenuOption } from '../../students/filter-menu/filter-menu';
import { ProjectFacets, ProjectSort } from '../../models/project.model';
import { PROJECT_TYPES, TYPE_LABEL } from '../project-utils';
import { FILTER_KEYS, ProjectFilters, SORTS, activeFilterCount } from '../project-filter-state';

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Filtres en ligne (« Type : Tous ▾ »), recherche et tri. Sous 768 px, la recherche reste
 * visible et les autres filtres passent dans un panneau qui glisse depuis le bas.
 */
@Component({
  selector: 'app-projects-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FilterMenu],
  templateUrl: './projects-filters.html',
  styleUrls: ['./projects-filters.css', './projects-filters-sheet.css'],
  host: { '(document:keydown.escape)': 'closeSheet()' },
})
export class ProjectsFilters {
  readonly filters = input.required<ProjectFilters>();
  readonly facets = input.required<ProjectFacets>();
  readonly changed = output<Partial<ProjectFilters>>();

  private readonly injector = inject(Injector);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');

  protected readonly sorts = SORTS;
  protected readonly sortOptions: MenuOption[] = SORTS.map(s => ({ value: s.value, label: s.label }));
  protected readonly types: MenuOption[] = PROJECT_TYPES.map(t => ({ value: t, label: TYPE_LABEL[t] }));
  protected readonly programmes = computed(() => this.facets().programmes.map(p => ({ value: p, label: p })));
  protected readonly axes = computed(() => this.facets().axes.map(a => ({ value: a.slug, label: a.nom })));
  protected readonly years = computed(() => this.facets().annees.map(y => ({ value: String(y), label: String(y) })));
  protected readonly countries = computed(() => this.facets().pays.map(p => ({ value: p, label: p })));
  protected readonly count = computed(() => activeFilterCount(this.filters()));

  protected readonly query = signal('');
  protected readonly sheetOpen = signal(false);
  private debounce: ReturnType<typeof setTimeout> | undefined;
  private lastEmitted: string | null = null;

  constructor() {
    effect(() => {
      const q = this.filters().q;
      if (q !== this.lastEmitted) this.query.set(q);
      this.lastEmitted = null;
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.debounce));
  }

  protected set(change: Partial<ProjectFilters>): void {
    this.changed.emit(change);
  }

  protected setSort(value: string): void {
    this.changed.emit({ tri: value as ProjectSort });
  }

  protected clear(): void {
    this.changed.emit(Object.fromEntries(FILTER_KEYS.map(k => [k, ''])) as Partial<ProjectFilters>);
  }

  protected onInput(value: string): void {
    this.query.set(value);
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.emitQuery(value), SEARCH_DEBOUNCE_MS);
  }

  protected emitQuery(q: string): void {
    clearTimeout(this.debounce);
    if (q === this.filters().q) return;
    this.lastEmitted = q;
    this.changed.emit({ q });
  }

  // ── Panneau mobile ─────────────────────────────────────────────────
  protected openSheet(): void {
    this.sheetOpen.set(true);
    afterNextRender(() => this.sheet()?.nativeElement.querySelector<HTMLElement>('select, button')?.focus(), { injector: this.injector });
  }

  protected closeSheet(): void {
    if (!this.sheetOpen()) return;
    this.sheetOpen.set(false);
    afterNextRender(() => this.opener()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Garde le focus dans le panneau ouvert. */
  protected trap(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const items = [...(this.sheet()?.nativeElement.querySelectorAll<HTMLElement>('select, button:not([disabled])') ?? [])];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  protected selectValue(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }
}
