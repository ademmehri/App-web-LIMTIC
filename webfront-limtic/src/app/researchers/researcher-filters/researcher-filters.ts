import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, PLATFORM_ID, afterNextRender, computed,
  effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { GradeCode } from '../../models/researcher.model';
import { Icon } from '../../shared/icon/icon';
import { GRADES } from '../researcher-labels';
import {
  ResearcherFilterState, SORT_OPTIONS, STATUS_OPTIONS, SortKey, StatusFilter, activeFilterCount,
} from '../researcher-filter-state';

export interface AxisOption {
  slug: string;
  nom: string;
  count: number;
}

const SEARCH_DEBOUNCE_MS = 250;
const MOBILE_QUERY = '(max-width: 767px)';

@Component({
  selector: 'app-researcher-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './researcher-filters.html',
  styleUrls: ['./researcher-filters.css', './researcher-filters-sheet.css'],
  host: {
    '[class.sheet-is-open]': 'sheetOpen()',
    '(document:keydown)': 'onDocumentKeydown($event)',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class ResearcherFilters {
  readonly filters = input.required<ResearcherFilterState>();
  readonly axes = input.required<AxisOption[]>();
  readonly resultCount = input<number | null>(null);
  readonly changed = output<Partial<ResearcherFilterState>>();
  readonly reset = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly injector = inject(Injector);

  private readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('searchInput');
  private readonly gradeTrigger = viewChild<ElementRef<HTMLButtonElement>>('gradeTrigger');
  private readonly sheetTrigger = viewChild<ElementRef<HTMLButtonElement>>('sheetTrigger');
  private readonly sheetClose = viewChild<ElementRef<HTMLButtonElement>>('sheetClose');

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly gradeGroups = (['A', 'B'] as const).map(corps => ({
    corps, grades: GRADES.filter(g => g.corps === corps),
  }));

  protected readonly query = signal('');
  protected readonly gradeOpen = signal(false);
  protected readonly sheetOpen = signal(false);
  protected readonly isMobile = signal(false);

  /** Filtres du panneau mobile (la recherche reste visible hors panneau). */
  protected readonly panelCount = computed(() => {
    const f = this.filters();
    return activeFilterCount({ ...f, q: '' });
  });

  private debounce: ReturnType<typeof setTimeout> | undefined;
  private lastEmittedQuery: string | null = null;

  constructor() {
    // L'URL fait foi : resynchronise le champ (bouton Précédent, lien partagé…)
    effect(() => {
      const q = this.filters().q;
      if (q !== this.lastEmittedQuery) this.query.set(q);
      this.lastEmittedQuery = null;
    });

    if (this.isBrowser) {
      const mq = window.matchMedia(MOBILE_QUERY);
      const sync = () => {
        this.isMobile.set(mq.matches);
        if (!mq.matches) this.sheetOpen.set(false);
      };
      sync();
      mq.addEventListener('change', sync);
      inject(DestroyRef).onDestroy(() => {
        mq.removeEventListener('change', sync);
        clearTimeout(this.debounce);
      });
    }
  }

  // ── Recherche ──────────────────────────────────────────────────────
  protected onSearchInput(value: string): void {
    this.query.set(value);
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.emitQuery(value), SEARCH_DEBOUNCE_MS);
  }

  protected submitSearch(event: Event): void {
    event.preventDefault();
    clearTimeout(this.debounce);
    this.emitQuery(this.query());
  }

  protected clearSearch(): void {
    clearTimeout(this.debounce);
    this.query.set('');
    this.emitQuery('');
    this.searchInput().nativeElement.focus();
  }

  private emitQuery(q: string): void {
    if (q === this.filters().q) return;
    this.lastEmittedQuery = q;
    this.changed.emit({ q });
  }

  // ── Axes, grades, statut, tri ──────────────────────────────────────
  protected toggleAxis(slug: string): void {
    const axes = this.filters().axes;
    this.changed.emit({ axes: axes.includes(slug) ? axes.filter(a => a !== slug) : [...axes, slug] });
  }

  protected toggleGrade(code: GradeCode, checked: boolean): void {
    const grades = this.filters().grades.filter(g => g !== code);
    this.changed.emit({ grades: checked ? [...grades, code] : grades });
  }

  protected setStatus(statut: StatusFilter): void {
    this.changed.emit({ statut });
  }

  protected setSort(tri: string): void {
    this.changed.emit({ tri: tri as SortKey });
  }

  protected isGradeChecked(code: GradeCode): boolean {
    return this.filters().grades.includes(code);
  }

  protected toggleGradeMenu(): void {
    this.gradeOpen.update(open => !open);
  }

  // ── Panneau mobile ─────────────────────────────────────────────────
  protected openSheet(): void {
    this.sheetOpen.set(true);
    afterNextRender(() => this.sheetClose()?.nativeElement.focus(), { injector: this.injector });
  }

  protected closeSheet(): void {
    if (!this.sheetOpen()) return;
    this.sheetOpen.set(false);
    this.sheetTrigger()?.nativeElement.focus();
  }

  // ── Clavier & clic extérieur ───────────────────────────────────────
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.gradeOpen()) {
        this.gradeOpen.set(false);
        this.gradeTrigger()?.nativeElement.focus();
      } else {
        this.closeSheet();
      }
      return;
    }
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isEditable(event.target)) {
      event.preventDefault();
      this.searchInput().nativeElement.focus();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.gradeOpen()) return;
    const menu = this.host.nativeElement.querySelector('.grade-menu');
    if (menu && !menu.contains(event.target as Node)) this.gradeOpen.set(false);
  }
}

export function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
