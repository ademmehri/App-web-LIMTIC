import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { DocumentDto, DocumentVisibilite, VisibilityChoice } from '../../../models/document.model';
import { DocumentService } from '../../../services/document.service';
import { Icon } from '../../../shared/icon/icon';
import { AdminStore } from '../../core/admin-store.service';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtPrimary } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { AdminAccess } from '../../core/admin-access.service';
import { DocumentActionKey } from '../document-actions';
import { DocumentCard } from '../document-card/document-card';
import {
  GroupKey, LANGUAGES, VISIBILITY_META, VISIBILITY_ORDER, displayTitle, formatDate, groupDocuments, isProcessing,
  languageLabel, parseDate, splitAuthors, visibilityIcon, visibilitySummary,
} from '../document-format';
import { DocumentOps } from '../document-ops.service';
import { DocumentQuickActions } from '../document-quick-actions/document-quick-actions';
import { DocumentStatus } from '../document-status/document-status';
import { DocumentWatcher } from '../document-watcher.service';
import { VisibilityDialog } from '../visibility-dialog/visibility-dialog';

type Tab = '' | 'a-verifier' | 'publies' | 'en-traitement' | 'echecs' | 'retires';
type Sort = 'recent' | 'ancien' | 'titre' | 'annee';
type Filters = { visibilite: string; annee: string; langue: string; liee: string };

const TAB_MATCH: Record<Exclude<Tab, ''>, (d: DocumentDto) => boolean> = {
  'a-verifier': d => d.statut === 'A_VERIFIER',
  publies: d => d.statut === 'PUBLIE',
  'en-traitement': d => isProcessing(d),
  echecs: d => d.statut === 'ECHEC',
  retires: d => d.statut === 'RETIRE',
};
const PAGE = 24;
const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const created = (d: DocumentDto) => parseDate(d.dateCreation)?.getTime() ?? 0;

/** « Documents » : PDF téléversés, statut d'extraction, vérification et visibilité. */
@Component({
  selector: 'app-documents-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Icon, ConfirmDialog, DataTable, DtCell, DocumentCard, DocumentQuickActions, DocumentStatus, VisibilityDialog,
  ],
  templateUrl: './documents-page.html',
  styleUrls: ['./documents-page.css', './documents-toolbar.css'],
})
export class DocumentsPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(AdminStore);
  protected readonly docs = inject(DocumentService);
  protected readonly ops = inject(DocumentOps);
  protected readonly watcher = inject(DocumentWatcher);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly table = viewChild(DataTable);

  protected readonly tabs: { key: Tab; label: string }[] = [
    { key: '', label: 'Tous' },
    { key: 'a-verifier', label: 'À vérifier' },
    { key: 'publies', label: 'Publiés' },
    { key: 'en-traitement', label: 'En traitement' },
    { key: 'echecs', label: 'Échecs' },
    { key: 'retires', label: 'Retirés' },
  ];
  protected readonly groupOptions: { value: GroupKey; label: string }[] = [
    { value: 'date', label: 'Date' }, { value: 'statut', label: 'Statut' }, { value: 'annee', label: 'Année' }, { value: 'visibilite', label: 'Visibilité' },
  ];
  protected readonly sortOptions: { value: Sort; label: string }[] = [
    { value: 'recent', label: 'Plus récents' }, { value: 'ancien', label: 'Plus anciens' },
    { value: 'titre', label: 'Titre (A → Z)' }, { value: 'annee', label: 'Année de parution' },
  ];
  protected readonly visibilityOptions = VISIBILITY_ORDER.map(v => ({ value: v, label: VISIBILITY_META[v].label }));
  protected readonly languages = LANGUAGES;
  protected readonly skeletons = [1, 2, 3, 4, 5, 6, 7, 8];

  protected readonly view = signal<'cartes' | 'tableau'>('cartes');
  protected readonly tab = signal<Tab>('');
  protected readonly q = signal('');
  protected readonly group = signal<GroupKey>('date');
  protected readonly sort = signal<Sort>('recent');
  protected readonly filters = signal<Filters>({ visibilite: '', annee: '', langue: '', liee: '' });
  protected readonly filtersOpen = signal(false);
  protected readonly limit = signal(PAGE);
  protected readonly selection = signal<DocumentDto[]>([]);

  protected readonly visibilityFor = signal<{ list: DocumentDto[]; publish: boolean } | null>(null);
  protected readonly retireFor = signal<DocumentDto[] | null>(null);
  protected readonly deleteFor = signal<DocumentDto[] | null>(null);
  private readonly access = inject(AdminAccess);
  protected readonly busy = signal(false);

  protected readonly loading = computed(() => this.docs.documents() === null && !this.docs.failed());
  protected readonly all = computed(() => this.docs.documents() ?? []);
  protected readonly counts = computed(() => {
    const list = this.all();
    const out: Record<string, number> = { '': list.length };
    for (const [key, match] of Object.entries(TAB_MATCH)) out[key] = list.filter(match).length;
    return out;
  });
  protected readonly years = computed(() => [...new Set(this.all().map(d => d.annee).filter((y): y is number => !!y))].sort((a, b) => b - a));
  protected readonly activeFilters = computed(() => Object.values(this.filters()).filter(Boolean).length);
  protected readonly isFiltered = computed(() => !!this.tab() || !!this.q().trim() || this.activeFilters() > 0);

  protected readonly visible = computed(() => {
    const tab = this.tab();
    const f = this.filters();
    const terms = norm(this.q().trim()).split(/\s+/).filter(Boolean);
    const list = this.all().filter(d =>
      (!tab || TAB_MATCH[tab](d))
      && (!f.visibilite || d.visibilite === f.visibilite)
      && (!f.annee || String(d.annee ?? '') === f.annee)
      && (!f.langue || (d.langue ?? 'INCONNUE') === f.langue)
      && (!f.liee || (f.liee === 'oui') === (d.publicationId !== null))
      && (!terms.length || (() => {
        const hay = norm([displayTitle(d), d.auteurs, d.motsCles, d.doi, d.annee, d.fichiers[0]?.nomOriginal].join(' '));
        return terms.every(t => hay.includes(t));
      })()));
    const sort = this.sort();
    const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
    return list.sort((a, b) => {
      if (sort === 'titre') return collator.compare(displayTitle(a), displayTitle(b));
      if (sort === 'annee') return (b.annee ?? 0) - (a.annee ?? 0) || created(b) - created(a);
      return sort === 'ancien' ? created(a) - created(b) : created(b) - created(a);
    });
  });
  protected readonly shown = computed(() => this.visible().slice(0, this.limit()));
  protected readonly groups = computed(() => {
    const totals = new Map(groupDocuments(this.visible(), this.group()).map(g => [g.key, g.items.length]));
    const groups = groupDocuments(this.shown(), this.group()).map(g => ({ ...g, total: totals.get(g.key) ?? g.items.length }));
    return this.group() === 'date' && this.sort() === 'ancien' ? groups.reverse() : groups;
  });

  // ── Tableau ──────────────────────────────────────────────────────
  private readonly publicationTitles = computed(() => new Map((this.store.publications() ?? []).map(p => [p.id, p.titre])));
  protected readonly columns: DtColumn<DocumentDto>[] = [
    { key: 'titre', label: 'Titre', value: d => displayTitle(d), primary: true, width: 'lg', hideable: false },
    { key: 'auteurs', label: 'Auteurs', value: d => splitAuthors(d.auteurs).join(', '), width: 'md' },
    { key: 'annee', label: 'Année', value: d => d.annee, width: 'xs' },
    { key: 'statut', label: 'Statut', value: d => d.statut, width: 'sm' },
    { key: 'visibilite', label: 'Visibilité', value: d => visibilitySummary(d), width: 'sm' },
    {
      key: 'publication', label: 'Publication liée', width: 'md',
      value: d => (d.publicationId === null ? '' : this.publicationTitles().get(d.publicationId) ?? `Publication n° ${d.publicationId}`),
    },
    { key: 'ajout', label: 'Ajouté le', value: d => d.dateCreation, width: 'sm', searchable: false },
  ];
  protected readonly rowKey = (d: DocumentDto) => d.id;
  protected readonly rowLabel = (d: DocumentDto) => displayTitle(d);
  protected readonly primary = (d: DocumentDto): DtPrimary =>
    (d.statut === 'A_VERIFIER' ? { key: 'review', label: 'Vérifier', emphasis: true } : { key: 'review', label: 'Ouvrir' });
  protected readonly rowActions: DtAction<DocumentDto>[] = [
    { key: 'download', label: 'Télécharger', icon: 'download', when: d => !isProcessing(d) },
    { key: 'visibility', label: 'Changer la visibilité', icon: 'eye' },
    { key: 'attach', label: 'Rattacher à une publication', icon: 'link' },
    { key: 'history', label: 'Historique', icon: 'history' },
    { key: 'retire', label: 'Retirer', icon: 'archive', danger: true, when: d => d.statut !== 'RETIRE' && !isProcessing(d) },
    { key: 'delete', label: 'Supprimer définitivement', icon: 'trash', danger: true, when: d => this.access.isStaff() && d.statut !== 'EN_TRAITEMENT' },
  ];
  protected readonly selectionPublishable = computed(() => this.selection().filter(d => this.ops.canPublish(d)).length);

  protected readonly formatDate = formatDate;
  protected readonly languageLabel = languageLabel;
  protected readonly visibilitySummary = visibilitySummary;
  protected readonly visibilityIcon = visibilityIcon;
  protected readonly displayTitle = displayTitle;

  constructor() {
    const p = this.route.snapshot.queryParamMap;
    if (p.get('affichage') === 'tableau') this.view.set('tableau');
    const tab = p.get('onglet') as Tab | null;
    if (tab && tab in TAB_MATCH) this.tab.set(tab);
    this.q.set(p.get('q') ?? '');
    const group = p.get('grouper') as GroupKey | null;
    if (group && this.groupOptions.some(o => o.value === group)) this.group.set(group);
    const sort = p.get('tri') as Sort | null;
    if (sort && this.sortOptions.some(o => o.value === sort)) this.sort.set(sort);
    const filters: Filters = {
      visibilite: p.get('visibilite') ?? '', annee: p.get('annee') ?? '', langue: p.get('langue') ?? '', liee: p.get('liee') ?? '',
    };
    this.filters.set(filters);
    this.filtersOpen.set(Object.values(filters).some(Boolean));

    this.reload();
    const stop = this.watcher.watch();
    inject(DestroyRef).onDestroy(stop);
  }

  protected reload(): void {
    this.docs.load().pipe(catchError(() => of(null))).subscribe(list => this.watcher.remember(list));
  }

  // ── Barre d'outils ───────────────────────────────────────────────
  protected setView(view: 'cartes' | 'tableau'): void {
    this.view.set(view);
    this.sync();
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.limit.set(PAGE);
    this.sync();
  }

  protected setQuery(value: string): void {
    this.q.set(value);
    this.limit.set(PAGE);
    this.sync();
  }

  protected setGroup(value: string): void {
    this.group.set(value as GroupKey);
    this.sync();
  }

  protected setSort(value: string): void {
    this.sort.set(value as Sort);
    this.sync();
  }

  protected setFilter(key: keyof Filters, value: string): void {
    this.filters.update(f => ({ ...f, [key]: value }));
    this.limit.set(PAGE);
    this.sync();
  }

  protected resetFilters(): void {
    this.filters.set({ visibilite: '', annee: '', langue: '', liee: '' });
    this.q.set('');
    this.tab.set('');
    this.sync();
  }

  protected focusSearch(): void {
    this.searchInput()?.nativeElement.focus();
  }

  protected showMore(): void {
    this.limit.update(n => n + PAGE);
  }

  protected onQuick(key: 'review' | 'failures' | 'search' | 'upload'): void {
    if (key === 'review') this.setTab('a-verifier');
    else if (key === 'failures') this.setTab('echecs');
  }

  // ── Actions ──────────────────────────────────────────────────────
  protected onCardAction(d: DocumentDto, key: DocumentActionKey): void {
    this.run(key, [d]);
  }

  protected onRowAction(e: DtActionEvent<DocumentDto>): void {
    this.run(e.key as DocumentActionKey, [e.row]);
  }

  protected run(key: DocumentActionKey, list: DocumentDto[]): void {
    const d = list[0];
    switch (key) {
      case 'review': void this.router.navigate(['/admin/documents', d.id]); break;
      case 'history': void this.router.navigate(['/admin/documents', d.id], { queryParams: { onglet: 'historique' } }); break;
      case 'attach': void this.router.navigate(['/admin/documents', d.id], { fragment: 'publication-liee' }); break;
      case 'download': this.ops.download(d); break;
      case 'visibility': this.visibilityFor.set({ list, publish: false }); break;
      case 'retire': this.retireFor.set(list); break;
      case 'delete': this.deleteFor.set(list); break;
    }
  }

  protected bulkPublish(): void {
    this.visibilityFor.set({ list: this.selection(), publish: true });
  }

  protected applyVisibility(choice: VisibilityChoice): void {
    const target = this.visibilityFor();
    if (!target) return;
    this.busy.set(true);
    const job = target.publish ? this.ops.publish(target.list, choice) : this.ops.setVisibility(target.list, choice);
    job.subscribe(() => {
      this.busy.set(false);
      this.visibilityFor.set(null);
      this.table()?.clearSelection();
    });
  }

  protected confirmRetire(): void {
    const list = this.retireFor();
    if (!list) return;
    this.busy.set(true);
    this.ops.retire(list).subscribe(() => {
      this.busy.set(false);
      this.retireFor.set(null);
      this.table()?.clearSelection();
    });
  }

  protected confirmDelete(): void {
    const list = this.deleteFor();
    if (!list) return;
    this.busy.set(true);
    this.ops.remove(list).subscribe(() => {
      this.busy.set(false);
      this.deleteFor.set(null);
      this.table()?.clearSelection();
    });
  }

  protected retireMessage(list: DocumentDto[]): string {
    return list.length === 1
      ? `« ${displayTitle(list[0])} » n’apparaîtra plus dans la recherche ni sur le site. Le fichier et son historique sont conservés.`
      : `${list.length} documents n’apparaîtront plus dans la recherche ni sur le site. Les fichiers et leur historique sont conservés.`;
  }

  /** Nom du fichier, seulement s'il apporte une information que le titre n'a pas. */
  protected fileName(d: DocumentDto): string | null {
    const name = d.fichiers[0]?.nomOriginal;
    if (!name) return null;
    const stem = norm(name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ')).trim();
    return stem === norm(d.titre.replace(/[_-]+/g, ' ')).trim() ? null : name;
  }

  protected visibilityLabel(v: DocumentVisibilite): string {
    return VISIBILITY_META[v].label;
  }

  private sync(): void {
    const f = this.filters();
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        affichage: this.view() === 'tableau' ? 'tableau' : null,
        onglet: this.tab() || null,
        q: this.q().trim() || null,
        grouper: this.group() !== 'date' ? this.group() : null,
        tri: this.sort() !== 'recent' ? this.sort() : null,
        visibilite: f.visibilite || null, annee: f.annee || null, langue: f.langue || null, liee: f.liee || null,
      },
    });
  }
}
