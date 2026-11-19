import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, PLATFORM_ID, afterNextRender, computed,
  effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { Icon } from '../../shared/icon/icon';
import { isEditable } from '../../researchers/researcher-filters/researcher-filters';
import { FilterMenu, MenuOption } from '../filter-menu/filter-menu';
import { VALIDATION_LABEL, WORDING, countLabel, yearLabel } from '../student-labels';
import {
  LevelFilter, SORT_CHOICES, SortKey, StatusFilter, StudentFilterState, panelFilterCount, sortLabel, sortToParam,
  statusOptions,
} from '../student-filter-state';
import { ValidationStatus } from '../../models/student.model';

interface Chip {
  id: string;
  label: string;
  pressed: boolean;
  change: Partial<StudentFilterState>;
}

const SEARCH_DEBOUNCE_MS = 250;
const MOBILE_QUERY = '(max-width: 767px)';

@Component({
  selector: 'app-students-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FilterMenu],
  templateUrl: './students-filters.html',
  // Même champ de recherche, mêmes puces et même panneau mobile que l'annuaire des chercheurs
  styleUrls: [
    '../../researchers/researcher-filters/researcher-filters.css',
    '../../researchers/researcher-filters/researcher-filters-sheet.css',
    './students-filters.css',
  ],
  host: {
    '[class.sheet-is-open]': 'sheetOpen()',
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
})
export class StudentsFilters {
  readonly filters = input.required<StudentFilterState>();
  readonly mode = input<'public' | 'admin'>('public');
  readonly supervisors = input.required<MenuOption[]>();
  readonly axes = input.required<MenuOption[]>();
  readonly promotions = input<string[]>([]);
  readonly resultCount = input<number | null>(null);
  readonly changed = output<Partial<StudentFilterState>>();
  readonly reset = output<void>();

  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly injector = inject(Injector);
  private readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('searchInput');
  private readonly sheetTrigger = viewChild<ElementRef<HTMLButtonElement>>('sheetTrigger');
  private readonly sheetClose = viewChild<ElementRef<HTMLButtonElement>>('sheetClose');

  protected readonly query = signal('');
  protected readonly sheetOpen = signal(false);
  protected readonly isMobile = signal(false);

  protected readonly wording = computed(() => WORDING[this.filters().type]);
  protected readonly panelCount = computed(() => panelFilterCount(this.filters()));
  protected readonly statusMenu = computed<MenuOption[]>(() => statusOptions(this.filters().type));
  protected readonly validationMenu: MenuOption[] = (Object.keys(VALIDATION_LABEL) as ValidationStatus[])
    .map(v => ({ value: v, label: VALIDATION_LABEL[v] }));
  protected readonly sortMenu = computed<MenuOption[]>(() => {
    const { tri, type } = this.filters();
    const choices = SORT_CHOICES.some(c => c.key === tri.key && c.desc === tri.desc) ? SORT_CHOICES : [...SORT_CHOICES, tri];
    return choices.map(c => ({ value: sortToParam(c), label: sortLabel(c, type) }));
  });
  protected readonly sortValue = computed(() => sortToParam(this.filters().tri));

  /** Puces rapides : exclusives, comme un contrôle segmenté. */
  protected readonly chips = computed<Chip[]>(() => {
    const f = this.filters();
    const notDone: StatusFilter = f.statut === 'termines' ? 'en-cours' : f.statut;
    if (f.type === 'doctorants') {
      const levels: LevelFilter[] = ['1', '2', '3', '4'];
      return [
        { id: 'all', label: 'Toutes', pressed: !f.niveau && f.statut !== 'termines', change: { niveau: '', statut: notDone } },
        ...levels.map(n => ({
          id: n, label: n === '4' ? '4e année et +' : yearLabel(Number(n)), pressed: f.niveau === n,
          change: { niveau: n, statut: 'en-cours' as StatusFilter, soutenance: null },
        })),
        { id: 'done', label: 'Soutenues', pressed: f.statut === 'termines' && !f.niveau, change: { niveau: '', statut: 'termines' } },
      ];
    }
    return [
      { id: 'all', label: 'Toutes', pressed: !f.promotion && f.statut !== 'termines', change: { promotion: '', statut: notDone } },
      ...this.promotions().map(p => ({
        id: p, label: p, pressed: f.promotion === p,
        change: { promotion: p, statut: 'tous' as StatusFilter, soutenance: null },
      })),
      { id: 'done', label: 'Diplômés', pressed: f.statut === 'termines' && !f.promotion, change: { promotion: '', statut: 'termines' } },
    ];
  });

  protected readonly showLabel = computed(() => {
    const n = this.resultCount();
    return n === null ? 'Afficher les résultats' : `Afficher ${countLabel(n, 'résultat', 'résultats')}`;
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

    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => clearTimeout(this.debounce));
    if (this.isBrowser) {
      const mq = window.matchMedia(MOBILE_QUERY);
      const sync = () => {
        this.isMobile.set(mq.matches);
        if (!mq.matches) this.sheetOpen.set(false);
      };
      sync();
      mq.addEventListener('change', sync);
      destroyRef.onDestroy(() => mq.removeEventListener('change', sync));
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

  // ── Menus ──────────────────────────────────────────────────────────
  protected setSort(value: string): void {
    this.changed.emit({ tri: { key: value.replace(/^-/, '') as SortKey, desc: value.startsWith('-') } });
  }

  protected setStatus(value: string): void {
    this.changed.emit({ statut: value as StatusFilter, ...(value === 'en-cours' ? { soutenance: null } : {}) });
  }

  protected setValidation(value: string): void {
    this.changed.emit({ validation: value as ValidationStatus | '' });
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

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeSheet();
      return;
    }
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isEditable(event.target)) {
      event.preventDefault();
      this.searchInput().nativeElement.focus();
    }
  }
}
