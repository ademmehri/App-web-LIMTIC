import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, model,
  output, signal, viewChild,
} from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { SearchFacets } from '../../services/publication-search.service';
import { SearchState, TYPE_OPTIONS, yearRange } from '../search-state';
import { SORT_LABELS, availableSorts, effectiveSort } from '../publication-sort';

interface Option { value: string; label: string; count?: number }

/**
 * Colonne de filtres à la manière de Google Scholar. Sur mobile, panneau
 * glissant depuis le bas (ouvert par le bouton « Filtres (n) » de la page).
 * Les groupes Type, Axe, Langue et Classement n'apparaissent que si les
 * données les renseignent.
 */
@Component({
  selector: 'app-search-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './search-filters.html',
  styleUrls: ['./search-filters.css', './search-filters-sheet.css'],
  host: { '(document:keydown.escape)': 'close()' },
})
export class SearchFilters {
  readonly state = input.required<SearchState>();
  readonly facets = input.required<SearchFacets | null>();
  readonly total = input<number | null>(null);
  readonly open = model(false);
  readonly changed = output<Partial<SearchState>>();
  readonly reset = output<void>();

  private readonly injector = inject(Injector);
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');

  private readonly year = new Date().getFullYear();
  protected readonly periods: Option[] = [
    { value: '', label: 'Date indifférente' },
    { value: `${this.year}-`, label: `Depuis ${this.year}` },
    { value: `${this.year - 1}-`, label: `Depuis ${this.year - 1}` },
    { value: `${this.year - 4}-`, label: `Depuis ${this.year - 4}` },
  ];
  /** Mêmes tris que le menu de la page de résultats. */
  protected readonly sorts = computed<Option[]>(() =>
    availableSorts(!!this.state().q.trim(), !!this.facets()?.axes.length).map(s => ({ value: s, label: SORT_LABELS[s] })));
  protected readonly sort = computed(() => effectiveSort(this.state().tri, !!this.state().q.trim(), !!this.facets()?.axes.length));

  protected readonly customOpen = signal(false);
  protected readonly isCustomPeriod = computed(() => {
    const a = this.state().annee;
    return !!a && !this.periods.some(p => p.value === a);
  });
  protected readonly customFrom = signal('');
  protected readonly customTo = signal('');

  protected readonly types = computed<Option[]>(() => {
    const counts = new Map((this.facets()?.types ?? []).map(f => [f.value, f.count]));
    if (!counts.size && !this.state().type) return [];
    return TYPE_OPTIONS.map(o => ({ ...o, count: o.value ? counts.get(o.value) ?? 0 : undefined }));
  });
  protected readonly axes = computed(() => this.facets()?.axes ?? []);
  protected readonly selectedAxes = computed(() => (this.state().axe ? this.state().axe.split(',') : []));
  protected readonly langs = computed<Option[]>(() => {
    const f = this.facets()?.langues ?? [];
    if (!f.length && !this.state().langue) return [];
    const count = (v: string) => f.find(x => x.value === v)?.count ?? 0;
    return [
      { value: '', label: 'Toutes les langues' },
      { value: 'fr', label: 'Français', count: count('fr') },
      { value: 'en', label: 'Anglais', count: count('en') },
    ];
  });
  protected readonly rankings = computed<Option[]>(() => {
    const f = this.facets()?.classements ?? [];
    if (!f.length && !this.state().classement) return [];
    return [{ value: '', label: 'Tous' }, ...f.map(x => ({ value: x.value, label: x.label, count: x.count }))];
  });

  constructor() {
    effect(() => {
      const { from, to } = yearRange(this.state().annee);
      this.customFrom.set(from ? String(from) : '');
      this.customTo.set(to ? String(to) : '');
      if (this.isCustomPeriod()) this.customOpen.set(true);
    });
    effect(() => {
      if (this.open()) afterNextRender(() => this.closeBtn()?.nativeElement.focus(), { injector: this.injector });
    });
  }

  protected set(change: Partial<SearchState>): void {
    this.changed.emit({ ...change, page: 1 });
  }

  protected toggleAxis(id: string): void {
    const current = this.selectedAxes();
    const next = current.includes(id) ? current.filter(a => a !== id) : [...current, id];
    this.set({ axe: next.join(',') });
  }

  protected applyCustom(event: Event): void {
    event.preventDefault();
    const from = this.customFrom().trim();
    const to = this.customTo().trim();
    const valid = (y: string) => !y || /^\d{4}$/.test(y);
    if (!valid(from) || !valid(to) || (!from && !to)) return;
    const [a, b] = from && to && +from > +to ? [to, from] : [from, to];
    this.set({ annee: `${a}-${b}` });
  }

  protected close(): void {
    this.open.set(false);
  }
}
