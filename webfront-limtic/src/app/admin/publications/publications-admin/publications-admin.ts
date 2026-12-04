import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import { KIND_LABEL, PublicationKind } from '../../../models/publication-draft.model';
import { PublicationResponse, StatutPublication } from '../../../models/publication.model';
import { AdminService } from '../../../services/admin-service';
import { PublicationService } from '../../../services/publication-service';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { AdminStore } from '../../core/admin-store.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { frDate, plural } from '../../members/format';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { PublicationPanel } from '../publication-panel/publication-panel';
import { authorsOf, depositor, kindLabel, kindOf, venueOf } from '../publication-format';
import { importLot, openImport } from '../../import/import-link';

const year = new Date().getFullYear();
const TAB_STATUS: Record<string, StatutPublication> = { 'en-attente': 'EN_ATTENTE', validees: 'PUBLIEE', rejetees: 'REJETEE' };

/**
 * Publications : toutes pour l'administration (/admin/publications), les siennes pour un
 * chercheur (/admin/mes-publications). Validation et rejet (motif obligatoire), détail et analyse IA.
 */
@Component({
  selector: 'app-publications-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DataTable, DtCell, StatusPill, ConfirmDialog, PublicationPanel],
  templateUrl: './publications-admin.html',
})
export class PublicationsAdmin {
  private readonly store = inject(AdminStore);
  private readonly admin = inject(AdminService);
  private readonly pubs = inject(PublicationService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly staff = inject(AdminAccess).isStaff();
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });

  protected readonly rows = computed(() => this.store.publications());
  protected readonly error = computed(() => this.store.publicationsFailed());
  protected readonly openId = signal<number | null>(null);
  protected readonly opened = computed(() => this.rows()?.find(p => p.id === this.openId()) ?? null);
  protected readonly rejecting = signal<PublicationResponse | null>(null);
  protected readonly deleting = signal<PublicationResponse | null>(null);
  protected readonly busy = signal(false);
  protected motif = '';
  protected readonly motifTouched = signal(false);

  private readonly axisName = computed(() => new Map(this.options().domaines.map(d => [d.id, d.nom])));
  protected readonly axesOf = (p: PublicationResponse) =>
    (p.details?.axes ?? p.axes?.map(a => a.id) ?? []).map(id => this.axisName().get(id) ?? '').filter(Boolean);

  protected readonly columns: DtColumn<PublicationResponse>[] = [
    { key: 'titre', label: 'Publication', primary: true, hideable: false, width: 'lg', value: p => p.titre },
    { key: 'type', label: 'Type', width: 'sm', value: p => kindLabel(p) },
    { key: 'annee', label: 'Année', align: 'end', width: 'xs', value: p => p.anneePublication },
    { key: 'auteurs', label: this.staff ? 'Déposée par' : 'Auteurs', width: 'md', value: p => (this.staff ? depositor(p) : authorsOf(p)) },
    { key: 'axes', label: 'Axes', width: 'md', sortable: false, visible: false, value: p => this.axesOf(p).join(', ') },
    { key: 'depot', label: 'Dépôt', width: 'sm', value: p => p.dateCreation },
    { key: 'statut', label: 'Statut', width: 'sm', value: p => ({ EN_ATTENTE: 'En attente', PUBLIEE: 'Validée', REJETEE: 'Rejetée' })[p.statut] },
    // Le chercheur voit le motif du rejet dans sa liste (et dans le panneau) avant de corriger et resoumettre
    { key: 'motif', label: 'Motif du rejet', width: 'md', sortable: false, visible: !this.staff,
      value: p => (p.statut === 'REJETEE' ? p.motifRejet ?? '' : '') },
  ];
  protected readonly tabs: DtTab[] = [
    { key: 'en-attente', label: 'En attente' }, { key: 'validees', label: 'Validées' }, { key: 'rejetees', label: 'Rejetées' },
  ];
  protected readonly tabMatch = (p: PublicationResponse, tab: string) => p.statut === TAB_STATUS[tab];

  protected readonly filters = computed<DtFilter<PublicationResponse>[]>(() => {
    const rows = this.rows() ?? [];
    const years = [...new Set(rows.map(p => p.anneePublication))].sort((a, b) => b - a);
    const list: DtFilter<PublicationResponse>[] = [
      { key: 'type', label: 'Type', options: [...(Object.entries(KIND_LABEL) as [PublicationKind, string][]).map(([value, label]) => ({ value, label })), { value: 'aucun', label: 'Non renseigné' }],
        match: (p, v) => (v === 'aucun' ? !kindOf(p) : kindOf(p) === v) },
      { key: 'annee', label: 'Année', options: years.map(y => ({ value: String(y), label: String(y) })), match: (p, v) => String(p.anneePublication) === v },
      { key: 'axe', label: 'Axe', options: this.options().domaines.map(d => ({ value: String(d.id), label: d.nom })),
        match: (p, v) => (p.details?.axes ?? p.axes?.map(a => a.id) ?? []).some(id => String(id) === v) },
    ];
    if (this.staff) {
      const people = [...new Set(rows.map(depositor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
      list.push({ key: 'auteur', label: 'Auteur', options: people.map(n => ({ value: n, label: n })), match: (p, v) => depositor(p) === v || authorsOf(p).includes(v) });
    }
    return list;
  });

  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (p: PublicationResponse) => boolean) => (rows ? rows.filter(f).length : undefined);
    return this.staff ? [
      { label: 'Publications', icon: 'file', value: rows?.length, apply: {} },
      { label: 'En attente de validation', icon: 'clock', value: n(p => p.statut === 'EN_ATTENTE'), apply: { tab: 'en-attente' } },
      { label: `Validées parues en ${year}`, icon: 'check', value: n(p => p.statut === 'PUBLIEE' && p.anneePublication === year), apply: { tab: 'validees', filters: { annee: String(year) } } },
      { label: 'Rejetées', icon: 'alert', value: n(p => p.statut === 'REJETEE'), apply: { tab: 'rejetees' } },
    ] : [
      { label: 'Mes publications', icon: 'file', value: rows?.length, apply: {} },
      { label: 'Validées', icon: 'check', value: n(p => p.statut === 'PUBLIEE'), apply: { tab: 'validees' } },
      { label: 'En attente', icon: 'clock', value: n(p => p.statut === 'EN_ATTENTE'), apply: { tab: 'en-attente' } },
      { label: 'À corriger', icon: 'alert', value: n(p => p.statut === 'REJETEE'), apply: { tab: 'rejetees' } },
    ];
  });

  protected readonly primary = (p: PublicationResponse): DtPrimary => {
    if (this.staff && p.statut === 'EN_ATTENTE') return { key: 'accept', label: 'Valider', emphasis: true };
    if (!this.staff && p.statut === 'REJETEE') return { key: 'edit', label: 'Corriger', emphasis: true };
    return { key: 'view', label: 'Voir' };
  };
  protected readonly actions: DtAction<PublicationResponse>[] = [
    { key: 'view', label: 'Voir le détail', icon: 'eye' },
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    ...(this.staff ? [
      { key: 'accept', label: 'Valider', icon: 'check', when: (p: PublicationResponse) => p.statut === 'EN_ATTENTE' },
      { key: 'reject', label: 'Rejeter', icon: 'close', when: (p: PublicationResponse) => p.statut === 'EN_ATTENTE' },
      { key: 'pending', label: 'Remettre en attente', icon: 'undo', when: (p: PublicationResponse) => p.statut !== 'EN_ATTENTE' },
    ] as DtAction<PublicationResponse>[] : []),
    { key: 'pdf', label: 'Télécharger le PDF', icon: 'download', when: p => !!(p.aunFichierPdf || p.nomFichierPdf) },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ];
  protected readonly key = (p: PublicationResponse) => p.id;
  protected readonly lot = importLot;
  protected readonly label = (p: PublicationResponse) => p.titre;
  protected readonly frDate = frDate;
  protected readonly kindLabel = kindLabel;
  protected readonly venueOf = venueOf;

  constructor() {
    if (this.store.publications() === null) this.reload();
  }

  protected reload(): void {
    this.store.publications.set(null);
    this.store.loadPublications().subscribe();
  }

  protected onAction(e: DtActionEvent<PublicationResponse>): void {
    const p = e.row;
    switch (e.key) {
      case 'view': this.openId.set(p.id); return;
      case 'edit': this.router.navigate(['/admin/publications', p.id, 'modifier']); return;
      case 'accept': this.setStatus(p, 'PUBLIEE'); return;
      case 'pending': this.setStatus(p, 'EN_ATTENTE'); return;
      case 'reject': this.askReject(p); return;
      case 'pdf': window.open(this.pubs.getPdfUrl(p.id), '_blank', 'noopener'); return;
      case 'delete': this.deleting.set(p); return;
    }
  }

  protected add(): void {
    this.router.navigate(['/admin/publications/nouvelle']);
  }

  protected setStatus(p: PublicationResponse, statut: StatutPublication, motif?: string): void {
    const previous = p.statut;
    this.busy.set(true);
    this.store.setStatus(p.id, statut, motif).subscribe({
      next: () => {
        this.busy.set(false);
        this.rejecting.set(null);
        const text = statut === 'PUBLIEE' ? 'Publication validée' : statut === 'REJETEE' ? 'Publication rejetée' : 'Publication remise en attente';
        this.toast.success(`${text} : « ${p.titre} ».`, {
          label: 'Annuler',
          run: () => this.store.setStatus(p.id, previous).subscribe({ error: err => this.toast.error(httpErrorMessage(err, 'Impossible d’annuler.')) }),
        });
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'Le changement de statut a échoué.')); },
    });
  }

  protected askReject(p: PublicationResponse): void {
    this.motif = '';
    this.motifTouched.set(false);
    this.rejecting.set(p);
  }

  protected confirmReject(): void {
    const p = this.rejecting();
    this.motifTouched.set(true);
    if (!p || this.motif.trim().length < 10) return;
    this.setStatus(p, 'REJETEE', this.motif.trim());
  }

  private remove(p: PublicationResponse): Observable<unknown> {
    return this.staff ? this.admin.deletePublication(p.id) : this.pubs.supprimer(p.id);
  }

  protected confirmDelete(): void {
    const p = this.deleting();
    if (!p) return;
    this.busy.set(true);
    this.remove(p).subscribe({
      next: () => {
        this.busy.set(false);
        this.deleting.set(null);
        this.openId.set(null);
        this.store.publications.update(list => list?.filter(x => x.id !== p.id) ?? null);
        this.toast.success(`Publication supprimée : « ${p.titre} ».`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  protected deleteMany(list: PublicationResponse[]): void {
    forkJoin(list.map(p => this.remove(p).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      if (list.length - failed) this.toast.success(`${plural(list.length - failed, 'publication supprimée', 'publications supprimées')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      this.store.loadPublications().subscribe();
    });
  }

  protected openImport(): void {
    openImport(this.router, 'publications', this.staff ? '/admin/publications' : '/admin/mes-publications');
  }
}
