import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { Chercheur } from '../../../models/moderator.model';
import { AdminService } from '../../../services/admin-service';
import { AxisAdminAdapter, AxisRow } from '../../../services/axis-admin-adapter.service';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { MemberOptionsService } from '../../core/member-options.service';
import { plural } from '../../members/format';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtPrimary, DtStat } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';

const pageReady = (r: AxisRow) => !!r.extras && r.extras.responsables.length > 0 && !!r.extras.imagePrincipale;

/** Axes de recherche : vrai CRUD des domaines + état du contenu de la page publique. */
@Component({
  selector: 'app-axes-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DataTable, DtCell, Avatar, StatusPill, SidePanel, ConfirmDialog],
  templateUrl: './axes-admin.html',
})
export class AxesAdmin {
  private readonly adapter = inject(AxisAdminAdapter);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly options = inject(MemberOptionsService);

  protected readonly rows = signal<AxisRow[] | null>(null);
  protected readonly error = signal(false);
  protected readonly chercheurs = signal<Chercheur[]>([]);
  protected readonly creating = signal(false);
  protected readonly toDelete = signal<AxisRow | null>(null);
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected form = { nom: '', description: '' };

  private readonly memberCount = computed(() => {
    const map = new Map<number, number>();
    for (const c of this.chercheurs()) for (const d of c.domaines ?? []) map.set(d.id, (map.get(d.id) ?? 0) + 1);
    return map;
  });

  protected readonly columns: DtColumn<AxisRow>[] = [
    { key: 'nom', label: 'Axe de recherche', primary: true, hideable: false, width: 'lg', value: r => r.domaine.nom },
    { key: 'description', label: 'Description', width: 'lg', sortable: false, value: r => r.domaine.description },
    { key: 'responsables', label: 'Responsables', width: 'md', sortable: false, value: r => r.extras?.responsables.map(p => `${p.prenom} ${p.nom}`).join(', ') },
    { key: 'chercheurs', label: 'Chercheurs', align: 'end', width: 'xs', value: r => this.memberCount().get(r.domaine.id) ?? 0 },
    { key: 'page', label: 'Page publique', width: 'sm', value: r => (pageReady(r) ? 'Complète' : 'À compléter') },
  ];
  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (r: AxisRow) => boolean) => (rows ? rows.filter(f).length : undefined);
    return [
      { label: 'Axes de recherche', icon: 'layers', value: rows?.length },
      { label: 'Chercheurs rattachés', icon: 'users', value: rows ? new Set(this.chercheurs().filter(c => c.domaines?.length).map(c => c.id)).size : undefined },
      { label: 'Pages à compléter', icon: 'alert', value: n(r => !pageReady(r)) },
    ];
  });
  protected readonly primary = (r: AxisRow): DtPrimary => (pageReady(r) ? { key: 'edit', label: 'Modifier' } : { key: 'edit', label: 'Compléter', emphasis: true });
  protected readonly actions: DtAction<AxisRow>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'view', label: 'Voir la page publique', icon: 'external', when: r => !!r.extras },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ];
  protected readonly key = (r: AxisRow) => r.domaine.id;
  protected readonly label = (r: AxisRow) => r.domaine.nom;
  protected readonly ready = pageReady;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    forkJoin({
      rows: this.adapter.list(),
      chercheurs: this.admin.getChercheurs().pipe(catchError(() => of([] as Chercheur[]))),
    }).subscribe({
      next: ({ rows, chercheurs }) => { this.chercheurs.set(chercheurs); this.rows.set(rows); },
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<AxisRow>): void {
    if (e.key === 'edit') this.router.navigate(['/admin/axes', e.row.domaine.id]);
    else if (e.key === 'view') window.open(`/axes/${e.row.extras!.slug}`, '_blank', 'noopener');
    else if (e.key === 'delete') this.toDelete.set(e.row);
  }

  protected openCreate(): void {
    this.form = { nom: '', description: '' };
    this.submitted.set(false);
    this.creating.set(true);
  }

  protected create(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (!this.form.nom.trim()) return;
    this.busy.set(true);
    this.admin.createDomaine({ nom: this.form.nom.trim(), description: this.form.description.trim() }).subscribe({
      next: d => {
        this.busy.set(false);
        this.creating.set(false);
        this.options.invalidate();
        this.toast.success(`Axe « ${d.nom} » créé : complétez maintenant sa page publique.`);
        this.router.navigate(['/admin/axes', d.id]);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La création de l’axe a échoué.')); },
    });
  }

  protected confirmDelete(): void {
    const r = this.toDelete();
    if (!r) return;
    this.busy.set(true);
    this.admin.deleteDomaine(r.domaine.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.options.invalidate();
        this.rows.update(list => list?.filter(x => x.domaine.id !== r.domaine.id) ?? null);
        this.toast.success(`Axe « ${r.domaine.nom} » supprimé.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  protected deleteMany(list: AxisRow[]): void {
    forkJoin(list.map(r => this.admin.deleteDomaine(r.domaine.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(x => x === 'error').length;
      if (list.length - failed) this.toast.success(`${plural(list.length - failed, 'axe supprimé', 'axes supprimés')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      this.options.invalidate();
      this.load();
    });
  }
}
