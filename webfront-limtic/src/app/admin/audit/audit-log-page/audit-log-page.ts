import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { Subject, catchError, distinctUntilChanged, map, merge, of, switchMap, tap } from 'rxjs';

import { AuditEntry, AuditPage, AuditQuery, AuditRole, AuditUser } from '../../../models/audit.model';
import { AuditService } from '../../../services/audit.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { Avatar } from '../../ui/avatar/avatar';
import { downloadBlob, today } from '../../ui/csv';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { DtDetail } from '../../ui/data-table/dt-detail.directive';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { AuditDiffDialog } from '../audit-diff-dialog/audit-diff-dialog';
import { AuditFilters, DEFAULT_PERIOD, PeriodPreset, PeriodValue, periodBounds } from '../audit-filters/audit-filters';
import {
  AUDIT_ACTIONS, AUDIT_ENTITIES, AUDIT_ORIGINS, AUDIT_ROLES, FILTER_ENTITIES, entityLink, formatDateTime,
} from '../audit-labels';
import { AuditRowDetails } from '../audit-row-details/audit-row-details';

const PRESETS: PeriodPreset[] = ['24h', '7j', '30j', 'annee', 'tout', 'perso'];
const options = <K extends string>(map: Record<K, string | { label: string }>) =>
  (Object.entries(map) as [K, string | { label: string }][]).map(([value, v]) => ({ value, label: typeof v === 'string' ? v : v.label }));

/**
 * Journal d'audit (`/admin/journal`) : historique en lecture seule, filtré et paginé par le serveur.
 * Tout l'état (recherche, filtres, période, page, tri) vit dans l'URL.
 */
@Component({
  selector: 'app-audit-log-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, DtCell, DtDetail, StatusPill, Avatar, RouterLink, Icon, AuditFilters, AuditRowDetails, AuditDiffDialog],
  templateUrl: './audit-log-page.html',
  styleUrl: './audit-log-page.css',
})
export class AuditLogPage {
  private readonly service = inject(AuditService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(AdminAccess).isAdmin;

  protected readonly rows = signal<AuditEntry[] | null>(null);
  protected readonly total = signal(0);
  protected readonly error = signal(false);
  protected readonly users = signal<AuditUser[]>([]);
  protected readonly diff = signal<AuditEntry | null>(null);
  protected readonly exporting = signal(false);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly reload$ = new Subject<void>();

  protected readonly period = computed<PeriodValue>(() => {
    const p = this.params();
    const raw = p.get('periode') as PeriodPreset | null;
    const preset = raw && PRESETS.includes(raw) ? raw : (p.get('du') || p.get('au') ? 'perso' : DEFAULT_PERIOD);
    return { preset, du: p.get('du') ?? '', au: p.get('au') ?? '' };
  });
  protected readonly elementLabel = computed(() => (this.params().get('element') ? this.params().get('elementNom') || this.params().get('element')! : ''));
  protected readonly emptyTitle = computed(() => (this.period().preset === 'tout' ? 'Aucune action enregistrée' : 'Aucune action sur cette période'));
  protected readonly emptyText = computed(() => (this.period().preset === 'tout'
    ? 'Les créations, modifications et validations apparaîtront ici.'
    : 'Choisissez une période plus large pour consulter les actions plus anciennes.'));

  private readonly query = computed(() => {
    const p = this.params();
    return {
      q: p.get('q') ?? '', action: p.get('action') ?? '', type: p.get('type') ?? '', utilisateur: p.get('utilisateur') ?? '',
      role: p.get('role') ?? '', element: p.get('element') ?? '', tri: p.get('tri') ?? '-date',
      page: Math.max(0, Number(p.get('page') ?? 1) - 1) || 0, taille: Number(p.get('taille')) || 10,
      period: this.period(),
    };
  });

  protected readonly columns: DtColumn<AuditEntry>[] = [
    { key: 'date', label: 'Date et heure', value: r => formatDateTime(r.date), hideable: false, width: 'xs' },
    { key: 'action', label: 'Action', value: r => AUDIT_ACTIONS[r.action]?.label ?? r.action, sortable: false, width: 'sm' },
    { key: 'utilisateur', label: 'Utilisateur', value: r => r.auteur, sortable: false, width: 'md' },
    { key: 'role', label: 'Rôle', value: r => (r.role ? AUDIT_ROLES[r.role] : ''), sortable: false, width: 'xs' },
    { key: 'type', label: 'Type d’élément', value: r => AUDIT_ENTITIES[r.entite]?.label ?? r.entite, sortable: false, width: 'sm' },
    { key: 'element', label: 'Élément', value: r => r.libelle, sortable: false, primary: true, width: 'md' },
    { key: 'origine', label: 'Origine', value: r => (r.origine ? AUDIT_ORIGINS[r.origine] : ''), sortable: false, width: 'xs' },
  ];

  protected readonly filters = computed<DtFilter<AuditEntry>[]>(() => [
    { key: 'action', label: 'Type d’action', options: options(AUDIT_ACTIONS), match: () => true },
    { key: 'type', label: 'Type d’élément', options: FILTER_ENTITIES.map(e => ({ value: e, label: AUDIT_ENTITIES[e].label })), match: () => true },
    { key: 'utilisateur', label: 'Utilisateur', options: this.users().map(u => ({ value: u.email, label: u.nom })), match: () => true },
    { key: 'role', label: 'Rôle', options: options<AuditRole>(AUDIT_ROLES), match: () => true },
  ]);

  protected readonly actions: DtAction<AuditEntry>[] = [
    { key: 'diff', label: 'Voir les modifications', icon: 'eye', when: r => r.action === 'MODIFICATION' },
    { key: 'copy', label: 'Copier l’identifiant', icon: 'copy' },
    { key: 'user', label: 'Filtrer sur cet utilisateur', icon: 'user', when: r => !!r.email || r.role === 'SYSTEME' },
    { key: 'element', label: 'Filtrer sur cet élément', icon: 'filters', when: r => r.action !== 'CONNEXION' },
  ];

  protected readonly key = (r: AuditEntry) => r.id;
  protected readonly label = (r: AuditEntry) => `${AUDIT_ACTIONS[r.action]?.label ?? r.action}, ${r.libelle}`;
  protected readonly actionOf = (r: AuditEntry) => AUDIT_ACTIONS[r.action];
  protected readonly entityOf = (r: AuditEntry) => AUDIT_ENTITIES[r.entite];
  protected readonly linkOf = (r: AuditEntry) => (r.action === 'SUPPRESSION' ? null : entityLink(r.entite, r.entiteId, r.libelle));
  protected readonly when = (r: AuditEntry) => formatDateTime(r.date).split(' ');

  constructor() {
    this.service.users().pipe(catchError(() => of([]))).subscribe(u => this.users.set(u));

    const changes = toObservable(this.query).pipe(distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)));
    merge(changes, this.reload$.pipe(map(() => this.query())))
      .pipe(
        tap(() => { this.rows.set(null); this.error.set(false); }),
        switchMap(q => this.service.search(this.toRequest(q)).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page: AuditPage | null) => {
        if (!page) { this.error.set(true); this.rows.set([]); return; }
        this.total.set(page.total);
        this.rows.set(page.items);
      });
  }

  private toRequest(q: ReturnType<AuditLogPage['query']>): AuditQuery {
    const { period, ...rest } = q;
    return { ...rest, ...periodBounds(period) };
  }

  protected refresh(): void {
    this.reload$.next();
  }

  protected exportCsv(): void {
    this.exporting.set(true);
    this.service.export({ ...this.toRequest(this.query()), page: 0 }).subscribe({
      next: blob => {
        this.exporting.set(false);
        downloadBlob(blob, `journal-audit-${today()}.csv`);
      },
      error: () => {
        this.exporting.set(false);
        this.toast.error('L’export n’a pas pu être généré. Vérifiez la connexion au serveur, puis réessayez.');
      },
    });
  }

  protected setPeriod(p: PeriodValue): void {
    this.navigate({
      periode: p.preset === DEFAULT_PERIOD ? null : p.preset,
      du: p.preset === 'perso' ? p.du || null : null,
      au: p.preset === 'perso' ? p.au || null : null,
    });
  }

  protected clearElement(): void {
    this.navigate({ element: null, elementNom: null });
  }

  protected onAction(e: DtActionEvent<AuditEntry>): void {
    const r = e.row;
    switch (e.key) {
      case 'diff': this.diff.set(r); break;
      case 'copy': this.copy(r.uid ?? String(r.id)); break;
      case 'user': this.navigate({ utilisateur: r.email || 'systeme' }); break;
      case 'element': this.navigate({ element: `${r.entite}:${r.entiteId ?? r.libelle}`, elementNom: r.libelle }); break;
    }
  }

  private copy(text: string): void {
    const fail = () => this.toast.error('Copie impossible : dépliez la ligne et sélectionnez l’identifiant à la main.');
    if (typeof navigator === 'undefined' || !navigator.clipboard) { fail(); return; }
    navigator.clipboard.writeText(text).then(() => this.toast.success('Identifiant copié dans le presse-papiers.'), fail);
  }

  private navigate(params: Params): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { ...params, page: null }, queryParamsHandling: 'merge' });
  }
}
