import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { NewsCategory, NewsItem, NewsStatus } from '../../../models/news.model';
import { NewsService } from '../../../services/news.service';
import { AuthService } from '../../../services/auth-service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { FilterMenu, MenuOption } from '../../../students/filter-menu/filter-menu';
import { NewsCard, NewsCardAction } from '../../../news/news-card/news-card';
import { NewsCategoryBar } from '../../../news/news-category-bar/news-category-bar';
import { NewsPagination } from '../../../news/news-pagination/news-pagination';
import {
  STATUS_LABEL, authorName, displayDate, effectiveStatus, matchesQuery, normalize, shortDate,
} from '../../../news/news-utils';
import { AdminAccess } from '../../core/admin-access.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { PillTone, StatusPill } from '../../ui/status-pill/status-pill';
import { NewsFormPanel } from '../news-form-panel/news-form-panel';

const GRID_SIZE = 12;

const STATUS_FILTERS: MenuOption[] = [
  { value: 'PUBLIEE', label: 'Publiées' },
  { value: 'BROUILLON', label: 'Brouillons' },
  { value: 'PROGRAMMEE', label: 'Programmées' },
  { value: 'EN_ATTENTE', label: 'En attente de validation' },
  { value: 'REJETEE', label: 'Rejetées' },
];

const TONE: Record<NewsStatus, PillTone> = {
  PUBLIEE: 'success', BROUILLON: 'neutral', PROGRAMMEE: 'info', EN_ATTENTE: 'warning', REJETEE: 'danger',
};

type Editing = { item: NewsItem | null; preview: boolean };

/**
 * Actualités (/admin/actualites) : grille de cartes (par défaut) ou tableau, catégories,
 * recherche, statut et auteur dans l'URL ; formulaire dans le panneau latéral. Un chercheur ne voit
 * que ses actualités ; l'administration valide ou rejette celles qu'il soumet.
 */
@Component({
  selector: 'app-news-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FilterMenu, NewsCard, NewsCategoryBar, NewsPagination, ConfirmDialog, DataTable, DtCell, StatusPill, NewsFormPanel],
  templateUrl: './news-admin.html',
  styleUrl: './news-admin.css',
})
export class NewsAdmin {
  private readonly service = inject(NewsService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly staff = inject(AdminAccess).isStaff();
  protected readonly rich = this.service.richFields;
  protected readonly gridSize = GRID_SIZE;
  protected readonly statusFilters = STATUS_FILTERS;
  protected readonly tone = TONE;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly skeletons = [0, 1, 2, 3, 4, 5];

  protected readonly options = toSignal(inject(MemberOptionsService).load(), {
    initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions,
  });
  protected readonly categories = toSignal(this.service.categories().pipe(catchError(() => of([] as NewsCategory[]))), {
    initialValue: [] as NewsCategory[],
  });

  // ── Filtres portés par l'URL ───────────────────────────────────────
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly f = computed(() => {
    const p = this.params();
    const page = Number(p.get('page'));
    return {
      categorie: p.get('categorie') ?? '',
      q: p.get('q') ?? '',
      statut: p.get('statut') ?? '',
      auteur: p.get('auteur') ?? '',
      page: Number.isInteger(page) && page > 1 ? page : 1,
      tableau: p.get('affichage') === 'tableau',
    };
  });

  // ── Données ────────────────────────────────────────────────────────
  private readonly me = computed(() => {
    const u = this.auth.user();
    const name = u ? normalize(`${u.prenom} ${u.nom}`) : '';
    const slug = this.options().researchers.find(r => normalize(`${r.prenom} ${r.nom}`) === name)?.slug ?? null;
    return { name, slug, label: u ? `${u.prenom} ${u.nom}`.trim() : '' };
  });
  private readonly all = signal<NewsItem[] | null>(null);
  protected readonly error = signal(false);
  protected readonly serverRestricted = signal(false);

  /** Un chercheur ne voit que ses actualités (filtre d'affichage ; contrôle de propriété côté back). */
  protected readonly rows = computed(() => {
    const list = this.all();
    if (!list || this.staff) return list;
    const me = this.me();
    return list.filter(n => (me.slug && n.auteur?.slug === me.slug) || normalize(authorName(n.auteur)) === me.name);
  });

  protected readonly filtered = computed(() => {
    const f = this.f();
    return (this.rows() ?? []).filter(n =>
      (!f.categorie || n.categorie?.slug === f.categorie)
      && (!f.statut || effectiveStatus(n) === f.statut)
      && (!f.auteur || normalize(authorName(n.auteur)) === f.auteur)
      && matchesQuery(n, f.q));
  });
  protected readonly pageItems = computed(() => {
    const p = this.f().page;
    return this.filtered().slice((p - 1) * GRID_SIZE, p * GRID_SIZE);
  });
  protected readonly hasFilters = computed(() => {
    const f = this.f();
    return !!(f.categorie || f.q.trim() || f.statut || f.auteur);
  });

  protected readonly authors = computed<MenuOption[]>(() => {
    const map = new Map<string, string>();
    for (const n of this.rows() ?? []) {
      const name = authorName(n.auteur);
      if (name) map.set(normalize(name), name);
    }
    return [...map].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  });

  protected readonly counts = computed(() => {
    const rows = this.rows();
    if (!rows) return null;
    const n = (s: NewsStatus) => rows.filter(x => effectiveStatus(x) === s).length;
    const parts = [`${n('PUBLIEE')} publiée${n('PUBLIEE') > 1 ? 's' : ''}`];
    const add = (s: NewsStatus, one: string, many: string) => { const c = n(s); if (c) parts.push(`${c} ${c > 1 ? many : one}`); };
    add('BROUILLON', 'brouillon', 'brouillons');
    add('PROGRAMMEE', 'programmée', 'programmées');
    add('EN_ATTENTE', 'en attente', 'en attente');
    add('REJETEE', 'rejetée', 'rejetées');
    return parts.join(' · ');
  });

  // ── Tableau ────────────────────────────────────────────────────────
  protected readonly columns: DtColumn<NewsItem>[] = [
    { key: 'titre', label: 'Titre', primary: true, hideable: false, width: 'lg', value: n => n.titre },
    { key: 'categorie', label: 'Catégorie', width: 'sm', value: n => n.categorie?.nom },
    { key: 'statut', label: 'Statut', width: 'sm', value: n => STATUS_LABEL[effectiveStatus(n)] },
    { key: 'auteur', label: 'Auteur', width: 'md', value: n => authorName(n.auteur) },
    { key: 'date', label: 'Date', width: 'sm', value: n => displayDate(n) },
    { key: 'une', label: 'À la une', width: 'xs', visible: false, value: n => (n.aLaUne ? 'Oui' : 'Non') },
  ];
  protected readonly key = (n: NewsItem) => n.id;
  protected readonly label = (n: NewsItem) => n.titre;
  protected readonly shortDate = (n: NewsItem) => shortDate(displayDate(n));
  protected readonly status = (n: NewsItem) => effectiveStatus(n);
  protected readonly tableActions = computed<DtAction<NewsItem>[]>(() => [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'public', label: 'Voir sur le site', icon: 'external', when: n => effectiveStatus(n) === 'PUBLIEE' },
    ...this.menuFor(null).map(a => ({ key: a.key, label: a.label, icon: a.icon, danger: a.danger, when: (n: NewsItem) => this.menuFor(n).some(x => x.key === a.key) })),
  ]);

  // ── Panneaux et dialogues ──────────────────────────────────────────
  protected readonly editing = signal<Editing | null>(null);
  protected readonly toDelete = signal<NewsItem | null>(null);
  protected readonly toReject = signal<NewsItem | null>(null);
  protected readonly motif = signal('');
  protected readonly motifError = signal(false);
  protected readonly busy = signal(false);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.all.set(null);
    this.error.set(false);
    this.service.adminList().subscribe({
      next: list => this.all.set(list),
      error: () => { this.all.set([]); this.error.set(true); },
    });
  }

  protected update(change: Record<string, string | number | boolean>): void {
    const f = { ...this.f(), page: 1, ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        categorie: f.categorie || null, q: String(f.q).trim() || null, statut: f.statut || null, auteur: f.auteur || null,
        page: Number(f.page) > 1 ? f.page : null, affichage: f.tableau ? 'tableau' : null,
      },
      replaceUrl: 'q' in change,
    });
  }

  protected resetFilters(): void {
    this.update({ categorie: '', q: '', statut: '', auteur: '' });
  }

  /** Actions du menu « ⋯ » selon le statut et le rôle (`null` : toutes les actions possibles). */
  protected menuFor(n: NewsItem | null): NewsCardAction[] {
    const s = n ? effectiveStatus(n) : null;
    const any = n === null;
    const out: NewsCardAction[] = [];
    if (this.staff && (any || s === 'EN_ATTENTE')) {
      out.push({ key: 'validate', label: 'Valider et publier', icon: 'check' }, { key: 'reject', label: 'Rejeter', icon: 'close' });
    }
    if (this.staff && this.rich && (any || (s === 'PUBLIEE' && !n!.aLaUne))) out.push({ key: 'feature', label: 'Mettre à la une', icon: 'award' });
    if (this.staff && this.rich && (any || (s === 'PUBLIEE' && n!.aLaUne))) out.push({ key: 'unfeature', label: 'Retirer de la une', icon: 'award' });
    if (this.staff && (any || s === 'BROUILLON')) out.push({ key: 'publish', label: 'Publier', icon: 'upload' });
    // Un chercheur soumet son actualité à la validation (après correction, si elle a été rejetée).
    if (!this.staff && (any || s === 'BROUILLON' || s === 'REJETEE')) out.push({ key: 'submit', label: 'Soumettre à validation', icon: 'upload' });
    out.push({ key: 'duplicate', label: 'Dupliquer', icon: 'copy' });
    if (any || s === 'PUBLIEE' || s === 'PROGRAMMEE') out.push({ key: 'unpublish', label: 'Dépublier', icon: 'eyeOff' });
    out.push({ key: 'delete', label: 'Supprimer', icon: 'trash', danger: true });
    return out;
  }

  protected onTableAction(e: DtActionEvent<NewsItem>): void {
    this.onAction(e.row, e.key);
  }

  protected onAction(n: NewsItem, key: string): void {
    switch (key) {
      case 'edit': this.editing.set({ item: n, preview: false }); break;
      case 'preview': this.editing.set({ item: n, preview: true }); break;
      case 'public': window.open(`/actualites/${n.slug}`, '_blank', 'noopener'); break;
      case 'feature': this.feature(n, true); break;
      case 'unfeature': this.feature(n, false); break;
      case 'publish': this.setStatus(n, 'PUBLIEE'); break;
      case 'submit': this.setStatus(n, 'EN_ATTENTE'); break;
      case 'unpublish': this.setStatus(n, 'BROUILLON'); break;
      case 'duplicate': this.duplicate(n); break;
      case 'validate': this.decide(n, 'PUBLIEE', null); break;
      case 'reject': this.motif.set(''); this.motifError.set(false); this.toReject.set(n); break;
      case 'delete': this.toDelete.set(n); break;
    }
  }

  protected openCreate(): void {
    this.editing.set({ item: null, preview: false });
  }

  protected onSaved(n: NewsItem): void {
    this.upsert(n);
    this.editing.set(null);
  }

  private upsert(n: NewsItem): void {
    this.all.update(list => {
      if (!list) return [n];
      const others = n.aLaUne ? list.map(x => (x.aLaUne && x.id !== n.id ? { ...x, aLaUne: false } : x)) : list;
      return others.some(x => x.id === n.id) ? others.map(x => (x.id === n.id ? n : x)) : [n, ...others];
    });
  }

  private feature(n: NewsItem, on: boolean): void {
    this.service.feature(n, on).subscribe({
      next: saved => {
        this.upsert(saved);
        this.toast.success(on ? `« ${n.titre} » est à la une de l’accueil.` : `« ${n.titre} » n’est plus à la une.`);
      },
      error: err => this.fail(err, 'La modification a échoué.'),
    });
  }

  private setStatus(n: NewsItem, statut: NewsStatus): void {
    this.service.setStatus(n, statut).subscribe({
      next: saved => {
        this.upsert(saved);
        this.toast.success(saved.statut === 'PUBLIEE' ? `« ${n.titre} » est publiée.` : saved.statut === 'EN_ATTENTE' ? `« ${n.titre} » est soumise à validation.` : `« ${n.titre} » est retirée du site.`, {
          label: 'Annuler', run: () => this.setStatus(saved, n.statut),
        });
      },
      error: err => this.fail(err, 'La modification a échoué.'),
    });
  }

  private duplicate(n: NewsItem): void {
    this.service.save({
      id: null, titre: `${n.titre} (copie)`, slug: '', chapeau: n.chapeau, contenu: n.contenu, categorie: n.categorie?.slug ?? '', axe: n.axe?.slug ?? '',
      elementLie: n.elementLie, image: n.image, auteur: n.auteur?.slug ?? null, aLaUne: false, statut: 'BROUILLON', datePublication: null,
    }, null).subscribe({
      next: saved => {
        this.upsert(saved);
        this.toast.success(`Copie enregistrée en brouillon : « ${saved.titre} ».`, { label: 'Modifier', run: () => this.editing.set({ item: saved, preview: false }) });
      },
      error: err => this.fail(err, 'La duplication a échoué.'),
    });
  }

  private decide(n: NewsItem, statut: 'PUBLIEE' | 'REJETEE', motif: string | null): void {
    this.busy.set(true);
    this.service.decide(n, statut, motif).subscribe({
      next: saved => {
        this.busy.set(false);
        this.toReject.set(null);
        this.upsert(saved);
        this.toast.success(statut === 'PUBLIEE' ? `« ${n.titre} » est validée et publiée.` : `« ${n.titre} » est rejetée ; l’auteur verra le motif.`);
      },
      error: err => { this.busy.set(false); this.fail(err, 'La décision n’a pas pu être enregistrée.'); },
    });
  }

  protected confirmReject(): void {
    const n = this.toReject();
    const motif = this.motif().trim();
    if (!n) return;
    if (!motif) { this.motifError.set(true); return; }
    this.decide(n, 'REJETEE', motif);
  }

  protected confirmDelete(): void {
    const n = this.toDelete();
    if (!n) return;
    this.busy.set(true);
    this.service.remove(n.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.all.update(list => list?.filter(x => x.id !== n.id) ?? null);
        this.toast.success(`« ${n.titre} » est supprimée.`);
        if (this.pageItems().length === 0 && this.f().page > 1) this.update({ page: this.f().page - 1 });
      },
      error: err => { this.busy.set(false); this.toDelete.set(null); this.fail(err, 'La suppression a échoué.'); },
    });
  }

  /** Le back refuse encore l'administrateur sur /api/moderateur/news (docs/backend-todo.md, Y-3). */
  private fail(err: unknown, fallback: string): void {
    if ((err as { status?: number })?.status === 403 && this.staff && !this.rich) {
      this.serverRestricted.set(true);
      this.toast.error('Action temporairement réservée aux chercheurs : correction en cours côté serveur.');
    } else {
      this.toast.error(httpErrorMessage(err, fallback));
    }
  }

  protected readonly meSlug = computed(() => this.me().slug);
  protected readonly meLabel = computed(() => this.me().label);
  protected readonly axes = computed(() => this.options().axes);
  protected readonly people = computed(() => this.options().people);
}
