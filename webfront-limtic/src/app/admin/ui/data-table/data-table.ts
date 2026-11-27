import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, TemplateRef, computed, contentChild, contentChildren, effect,
  inject, input, output, signal, untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';

import { StorageHelper } from '../../../helpers/storage.helper';
import { Icon } from '../../../shared/icon/icon';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { downloadBlob, toCsv, today } from '../csv';
import { DtCell, DtCellContext } from './dt-cell.directive';
import { DtDetail } from './dt-detail.directive';
import {
  DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtQuery, DtStat, DtTab, PAGE_SIZES,
} from './data-table.types';

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const COLLATOR = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const RESERVED = ['q', 'tri', 'page', 'taille', 'vue', 'import'];
let seq = 0;

type Popover = { kind: 'row'; key: string; top: number; right: number } | { kind: 'sort' | 'columns' };

/**
 * Tableau de données du back-office : indicateurs, onglets, barre d'outils
 * (exporter, importer, supprimer la sélection, trier, rechercher, filtrer, ajouter),
 * sélection multiple, colonnes triables et paramétrables, actions par ligne,
 * pagination côté client (par défaut) ou serveur (`total` renseigné), état synchronisé avec l'URL.
 * Lignes dépliables avec `<ng-template dtDetail>` ; outils supplémentaires projetés
 * dans la barre avec les attributs `dtToolsStart` et `dtToolsEnd`.
 */
@Component({
  selector: 'app-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, Icon, ConfirmDialog],
  templateUrl: './data-table.html',
  styleUrls: ['./data-table.css', './data-table-toolbar.css', './data-table-grid.css', './data-table-mobile.css', './data-table-detail.css'],
  host: { '(document:click)': 'onDocClick($event)', '(document:keydown.escape)': 'closePopover(true)' },
})
export class DataTable<T> {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly uid = `dt${++seq}`;

  /** Identifiant stable (préférences de colonnes). */
  readonly id = input.required<string>();
  readonly caption = input.required<string>();
  /** `null` : chargement en cours. */
  readonly rows = input<T[] | null>(null);
  readonly error = input(false);
  readonly columns = input.required<DtColumn<T>[]>();
  readonly rowKey = input.required<(row: T) => string | number>();
  readonly rowLabel = input<(row: T) => string>(() => '');

  readonly stats = input<DtStat[]>([]);
  readonly tabs = input<DtTab[]>([]);
  readonly tabMatch = input<((row: T, tab: string) => boolean) | null>(null);
  readonly filters = input<DtFilter<T>[]>([]);
  readonly primary = input<((row: T) => DtPrimary | null) | null>(null);
  readonly actions = input<DtAction<T>[]>([]);

  readonly addLabel = input<string | null>(null);
  readonly canImport = input(false);
  readonly canExport = input(true);
  readonly selectable = input(true);
  readonly canDelete = input(false);
  /** Libellé de l'action groupée (« Supprimer », « Archiver »). */
  readonly deleteLabel = input('Supprimer');
  readonly itemNames = input<[string, string]>(['élément', 'éléments']);
  readonly searchPlaceholder = input('Rechercher…');
  /** Champ de recherche du tableau ; `false` quand la page fournit déjà sa propre recherche. */
  readonly searchable = input(true);
  readonly emptyTitle = input('Aucun élément');
  readonly emptyText = input('');
  readonly exportName = input('export');
  readonly defaultSort = input('');
  readonly syncUrl = input(true);
  /** Mode serveur : nombre total de lignes côté back ; `rows` contient alors la page courante. */
  readonly total = input<number | null>(null);
  /** Afficher le menu « Trier par » (les en-têtes restent triables). */
  readonly sortMenu = input(true);
  /** Filtres appliqués hors du tableau (période…) : l'état vide devient « Aucun résultat ». */
  readonly filtered = input(false);
  /** Lot d'import d'une ligne : `?import=12` n'affiche que les fiches de cet import. */
  readonly importOf = input<((row: T) => string | number | null | undefined) | null>(null);

  readonly add = output<void>();
  readonly importClick = output<void>();
  readonly deleteRows = output<T[]>();
  readonly action = output<DtActionEvent<T>>();
  readonly queryChange = output<DtQuery>();
  readonly retry = output<void>();
  /** Lignes cochées, pour des actions groupées projetées dans `dtToolsStart`. */
  readonly selectionChange = output<T[]>();

  private readonly cells = contentChildren(DtCell);
  private readonly detail = contentChild(DtDetail);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly skeletonRows = [1, 2, 3, 4, 5, 6];

  protected readonly q = signal('');
  protected readonly sort = signal('');
  protected readonly page = signal(0);
  protected readonly size = signal<number>(10);
  protected readonly tab = signal('');
  protected readonly filterValues = signal<Record<string, string>>({});
  protected readonly filtersOpen = signal(false);
  protected readonly hidden = signal<ReadonlySet<string>>(new Set());
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly popover = signal<Popover | null>(null);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly importScope = signal('');
  protected readonly confirmDelete = signal(false);

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly templates = computed(() => {
    const map = new Map<string, TemplateRef<DtCellContext>>();
    for (const c of this.cells()) map.set(c.key(), c.template);
    return map;
  });

  protected readonly detailTemplate = computed(() => this.detail()?.template ?? null);
  protected readonly visibleColumns = computed(() => this.columns().filter(c => !this.hidden().has(c.key)));
  protected readonly hideableColumns = computed(() => this.columns().filter(c => c.hideable !== false));
  protected readonly sortableColumns = computed(() => this.columns().filter(c => c.sortable !== false));
  protected readonly serverMode = computed(() => this.total() !== null);
  protected readonly hasRowActions = computed(() => !!this.primary() || this.actions().length > 0);
  protected readonly columnCount = computed(() =>
    this.visibleColumns().length + (this.selectable() ? 1 : 0) + (this.detailTemplate() ? 1 : 0) + (this.hasRowActions() ? 1 : 0));
  protected readonly activeFilterCount = computed(() => Object.values(this.filterValues()).filter(Boolean).length);
  protected readonly sortKey = computed(() => this.sort().replace(/^-/, ''));
  protected readonly sortDesc = computed(() => this.sort().startsWith('-'));
  protected readonly sortLabel = computed(() => this.columns().find(c => c.key === this.sortKey())?.label ?? 'Trier');

  /** Lignes après onglet, filtres, recherche et tri (mode client). */
  protected readonly processed = computed<T[]>(() => {
    const rows = this.rows() ?? [];
    if (this.serverMode()) return rows;
    const tab = this.tab();
    const match = this.tabMatch();
    const filters = this.filters();
    const values = this.filterValues();
    const terms = norm(this.q().trim()).split(/\s+/).filter(Boolean);
    const searchCols = this.columns().filter(c => c.searchable !== false);
    const scope = this.importScope();
    const lot = this.importOf();
    let out = rows.filter(r =>
      (!scope || !lot || String(lot(r) ?? '') === scope)
      && (!tab || !match || match(r, tab))
      && filters.every(f => !values[f.key] || f.match(r, values[f.key]))
      && (!terms.length || (() => { const hay = norm(searchCols.map(c => c.value(r)).join(' ')); return terms.every(t => hay.includes(t)); })()));
    const col = this.columns().find(c => c.key === this.sortKey());
    if (col) {
      const dir = this.sortDesc() ? -1 : 1;
      out = [...out].sort((a, b) => {
        const va = col.value(a);
        const vb = col.value(b);
        if (va === vb) return 0;
        if (va === null || va === undefined || va === '') return 1;
        if (vb === null || vb === undefined || vb === '') return -1;
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : COLLATOR.compare(String(va), String(vb))) * dir;
      });
    }
    return out;
  });

  protected readonly count = computed(() => (this.serverMode() ? this.total() ?? 0 : this.processed().length));
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.count() / this.size())));
  protected readonly pageRows = computed(() => {
    if (this.serverMode()) return this.processed();
    const start = this.page() * this.size();
    return this.processed().slice(start, start + this.size());
  });
  protected readonly range = computed(() => {
    const n = this.count();
    if (!n) return '0';
    const start = this.page() * this.size() + 1;
    return `${start}–${Math.min(n, start + this.size() - 1)} sur ${n}`;
  });
  protected readonly pages = computed(() => {
    const n = this.pageCount();
    const p = this.page();
    const set = new Set([0, n - 1, p - 1, p, p + 1].filter(i => i >= 0 && i < n));
    const list = [...set].sort((a, b) => a - b);
    const out: (number | null)[] = [];
    list.forEach((v, i) => { if (i && v - list[i - 1] > 1) out.push(null); out.push(v); });
    return out;
  });

  protected readonly selectedRows = computed(() => {
    const sel = this.selected();
    const key = this.rowKey();
    return (this.rows() ?? []).filter(r => sel.has(String(key(r))));
  });
  protected readonly allOnPageSelected = computed(() => {
    const rows = this.pageRows();
    const key = this.rowKey();
    return rows.length > 0 && rows.every(r => this.selected().has(String(key(r))));
  });
  protected readonly someOnPageSelected = computed(() => !this.allOnPageSelected() && this.pageRows().some(r => this.selected().has(String(this.rowKey()(r)))));
  protected readonly isFiltered = computed(() =>
    !!this.q() || this.activeFilterCount() > 0 || !!this.tab() || !!this.importScope() || this.filtered());
  protected readonly noData = computed(() => (this.rows()?.length ?? 0) === 0 && (!this.serverMode() || !this.isFiltered()));

  constructor() {
    effect(() => {
      const stored = StorageHelper.get(`limtic_dt_cols_${this.id()}`);
      const initial = new Set(this.columns().filter(c => c.visible === false).map(c => c.key));
      untracked(() => this.hidden.set(stored ? new Set(JSON.parse(stored) as string[]) : initial));
    });
    effect(() => {
      const keys = new Set((this.rows() ?? []).map(r => String(this.rowKey()(r))));
      untracked(() => this.selected.update(s => new Set([...s].filter(k => keys.has(k)))));
    });
    effect(() => {
      const rows = this.selectedRows();
      untracked(() => this.selectionChange.emit(rows));
    });
    effect(() => {
      const max = this.pageCount() - 1;
      if (untracked(this.page) > max) untracked(() => this.page.set(max));
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(p => {
      if (!this.syncUrl()) return;
      this.q.set(p.get('q') ?? '');
      this.sort.set(p.get('tri') ?? this.defaultSort());
      this.page.set(Math.max(0, Number(p.get('page') ?? 1) - 1) || 0);
      const size = Number(p.get('taille'));
      this.size.set(PAGE_SIZES.includes(size as 10) ? size : 10);
      this.tab.set(p.get('vue') ?? '');
      this.importScope.set(p.get('import') ?? '');
      const values: Record<string, string> = {};
      for (const f of this.filters()) if (p.get(f.key)) values[f.key] = p.get(f.key)!;
      this.filterValues.set(values);
      if (Object.keys(values).length) this.filtersOpen.set(true);
      this.emitQuery();
    });
    effect(() => {
      if (!this.sort() && this.defaultSort()) untracked(() => this.sort.set(this.defaultSort()));
    });
  }

  // ── État ←→ URL ────────────────────────────────────────────────────
  private commit(): void {
    this.emitQuery();
    if (!this.syncUrl()) return;
    const params: Params = {
      q: this.q() || null,
      tri: this.sort() && this.sort() !== this.defaultSort() ? this.sort() : null,
      page: this.page() > 0 ? this.page() + 1 : null,
      taille: this.size() !== 10 ? this.size() : null,
      vue: this.tab() || null,
      import: this.importScope() || null,
    };
    for (const f of this.filters()) {
      if (RESERVED.includes(f.key)) continue;
      params[f.key] = this.filterValues()[f.key] || null;
    }
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private emitQuery(): void {
    this.queryChange.emit({ q: this.q(), sort: this.sort(), page: this.page(), size: this.size(), tab: this.tab(), filters: this.filterValues() });
  }

  protected onSearch(value: string): void {
    this.q.set(value);
    this.page.set(0);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.commit(), 300);
  }

  protected setTab(key: string): void {
    this.tab.set(key);
    this.page.set(0);
    this.commit();
  }

  protected setFilter(key: string, value: string): void {
    this.filterValues.update(v => ({ ...v, [key]: value }));
    this.page.set(0);
    this.commit();
  }

  protected resetFilters(): void {
    this.filterValues.set({});
    this.q.set('');
    this.tab.set('');
    this.importScope.set('');
    this.page.set(0);
    this.commit();
  }

  protected applyStat(s: DtStat): void {
    if (!s.apply) return;
    this.tab.set(s.apply.tab ?? '');
    const values = Object.fromEntries(Object.entries(s.apply.filters ?? {}).filter((e): e is [string, string] => !!e[1]));
    this.filterValues.set(values);
    if (Object.keys(values).length) this.filtersOpen.set(true);
    this.page.set(0);
    this.commit();
  }

  protected toggleSort(key: string): void {
    this.sort.set(this.sortKey() === key && !this.sortDesc() ? `-${key}` : key);
    this.page.set(0);
    this.commit();
  }

  protected setSort(key: string, desc: boolean): void {
    this.sort.set(desc ? `-${key}` : key);
    this.page.set(0);
    this.popover.set(null);
    this.commit();
  }

  protected ariaSort(key: string): 'ascending' | 'descending' | 'none' {
    return this.sortKey() !== key ? 'none' : this.sortDesc() ? 'descending' : 'ascending';
  }

  protected goTo(page: number): void {
    this.page.set(Math.min(Math.max(0, page), this.pageCount() - 1));
    this.commit();
    this.host.nativeElement.querySelector<HTMLElement>('.grid-wrap')?.scrollTo({ top: 0 });
  }

  protected setSize(value: string): void {
    this.size.set(Number(value));
    this.page.set(0);
    this.commit();
  }

  protected clearImportScope(): void {
    this.importScope.set('');
    this.page.set(0);
    this.commit();
  }

  // ── Lignes dépliables ──────────────────────────────────────────────
  protected toggleDetail(row: T): void {
    const k = this.keyOf(row);
    this.expanded.update(s => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  protected detailId(key: string): string {
    return `${this.uid}-d-${key}`;
  }

  // ── Colonnes ───────────────────────────────────────────────────────
  protected toggleColumn(key: string): void {
    this.hidden.update(h => {
      const next = new Set(h);
      if (next.has(key)) next.delete(key); else next.add(key);
      StorageHelper.set(`limtic_dt_cols_${this.id()}`, JSON.stringify([...next]));
      return next;
    });
  }

  // ── Sélection ──────────────────────────────────────────────────────
  protected keyOf(row: T): string {
    return String(this.rowKey()(row));
  }

  protected toggleRow(row: T): void {
    const k = this.keyOf(row);
    this.selected.update(s => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  protected togglePage(): void {
    const keys = this.pageRows().map(r => this.keyOf(r));
    const all = this.allOnPageSelected();
    this.selected.update(s => {
      const next = new Set(s);
      keys.forEach(k => (all ? next.delete(k) : next.add(k)));
      return next;
    });
  }

  clearSelection(): void {
    this.selected.set(new Set());
  }

  protected confirmBulkDelete(): void {
    this.confirmDelete.set(false);
    this.deleteRows.emit(this.selectedRows());
  }

  protected deleteMessage(): string {
    const n = this.selectedRows().length;
    const [one, many] = this.itemNames();
    const archive = this.deleteLabel() !== 'Supprimer';
    const verb = archive ? (n > 1 ? 'seront archivés' : 'sera archivé') : (n > 1 ? 'seront supprimés' : 'sera supprimé');
    return `${n} ${n > 1 ? many : one} ${verb}.${archive ? ' Ils n’apparaîtront plus sur le site.' : ' Cette action est définitive.'}`;
  }

  // ── Actions par ligne ──────────────────────────────────────────────
  protected actionsFor(row: T): DtAction<T>[] {
    return this.actions().filter(a => !a.when || a.when(row));
  }

  protected run(key: string, row: T): void {
    this.popover.set(null);
    this.action.emit({ key, row });
  }

  protected openRowMenu(row: T, button: HTMLElement): void {
    const k = this.keyOf(row);
    const current = this.popover();
    if (current?.kind === 'row' && current.key === k) { this.popover.set(null); return; }
    const r = button.getBoundingClientRect();
    const below = window.innerHeight - r.bottom > 220;
    this.popover.set({ kind: 'row', key: k, top: below ? r.bottom + 6 : Math.max(8, r.top - 6 - 40 * this.actionsFor(row).length - 12), right: window.innerWidth - r.right });
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('.row-menu button')?.focus());
  }

  protected togglePopover(kind: 'sort' | 'columns'): void {
    this.popover.set(this.popover()?.kind === kind ? null : { kind });
  }

  protected isRowMenu(row: T): boolean {
    const p = this.popover();
    return p?.kind === 'row' && p.key === this.keyOf(row);
  }

  protected rowMenuPos(): { top: number; right: number } {
    const p = this.popover();
    return p?.kind === 'row' ? p : { top: 0, right: 0 };
  }

  closePopover(refocus = false): void {
    const p = this.popover();
    if (!p) return;
    this.popover.set(null);
    if (refocus && p.kind === 'row') {
      this.host.nativeElement.querySelector<HTMLElement>(`[data-menu-for="${CSS.escape(p.key)}"]`)?.focus();
    }
  }

  protected onDocClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (this.popover() && !t.closest('.popover, .row-menu, [data-popover-trigger]')) this.popover.set(null);
  }

  protected onMenuKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button'));
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  }

  // ── Export ─────────────────────────────────────────────────────────
  protected exportCsv(): void {
    const cols = this.visibleColumns().filter(c => c.export !== false);
    const source = this.selectedRows().length ? this.selectedRows() : this.processed();
    downloadBlob(toCsv(cols.map(c => c.label), source.map(r => cols.map(c => c.value(r)))), `${this.exportName()}-${today()}.csv`);
  }

  protected display(col: DtColumn<T>, row: T): string {
    const v = col.value(row);
    return v === null || v === undefined || v === '' ? '—' : String(v);
  }
}
