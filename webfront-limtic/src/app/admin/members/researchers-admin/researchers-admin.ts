import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of, switchMap } from 'rxjs';

import { Chercheur } from '../../../models/moderator.model';
import { AdminService } from '../../../services/admin-service';
import { MembersApi } from '../../../services/api/members-api.service';
import { personSlug } from '../../../services/api/members.api';
import { FormWorkflowService } from '../../../services/form-workflow.service';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminStore } from '../../core/admin-store.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { MemberForm, MemberSave } from '../member-form/member-form';
import { frDate, fullName, plural } from '../format';
import { importLot, openImport } from '../../import/import-link';

const incomplete = (c: Chercheur) => !c.domaines?.length || !c.telephone || !c.institution;
/** Fiche visible sur le site (validée, ou verrouillée après la clôture du rapport). */
const published = (c: Chercheur) => c.statutValidation === 'VALIDE' || c.statutValidation === 'VERROUILLE';
const validation = (c: Chercheur) => (c.statutValidation === 'VERROUILLE' ? 'VALIDE' : c.statutValidation ?? 'BROUILLON');
const VALIDATION_LABEL: Record<string, string> = { BROUILLON: 'Brouillon', SOUMIS: 'À valider', VALIDE: 'Validée' };

/** Chercheurs permanents (GET/POST/PUT/DELETE /api/admin/chercheurs). */
@Component({
  selector: 'app-researchers-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, DtCell, Avatar, SidePanel, MemberForm, ConfirmDialog, StatusPill],
  templateUrl: './researchers-admin.html',
})
export class ResearchersAdmin {
  private readonly router = inject(Router);
  private readonly admin = inject(AdminService);
  private readonly store = inject(AdminStore);
  private readonly toast = inject(ToastService);
  private readonly memberOptions = inject(MemberOptionsService);
  private readonly membersApi = inject(MembersApi);
  private readonly workflow = inject(FormWorkflowService);
  private readonly form = viewChild(MemberForm);

  protected readonly rows = signal<Chercheur[] | null>(null);
  protected readonly error = signal(false);
  protected readonly options = toSignal(this.memberOptions.load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });

  protected readonly panel = signal<{ item: Chercheur | null } | null>(null);
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly toDelete = signal<Chercheur | null>(null);

  private readonly pubCount = computed(() => {
    const map = new Map<number, number>();
    for (const p of this.store.publications() ?? []) if (p.statut === 'PUBLIEE') map.set(p.compteId, (map.get(p.compteId) ?? 0) + 1);
    return map;
  });

  protected readonly columns: DtColumn<Chercheur>[] = [
    { key: 'nom', label: 'Chercheur', primary: true, hideable: false, width: 'lg', value: c => fullName(c.compte) },
    { key: 'email', label: 'E-mail', value: c => c.compte.email },
    { key: 'telephone', label: 'Téléphone', value: c => c.telephone, width: 'sm' },
    { key: 'institution', label: 'Institution', value: c => c.institution },
    { key: 'axes', label: 'Axes de recherche', width: 'lg', sortable: false, value: c => (c.domaines ?? []).map(d => d.nom).join(', ') },
    { key: 'validation', label: 'Fiche', width: 'sm', value: c => VALIDATION_LABEL[validation(c)] },
    { key: 'publications', label: 'Publications', align: 'end', width: 'xs', value: c => this.pubCount().get(c.compte.id) ?? 0 },
    { key: 'creation', label: 'Ajouté le', width: 'sm', visible: false, value: c => frDate(c.dateCreation) },
  ];

  protected readonly filters = computed<DtFilter<Chercheur>[]>(() => [
    { key: 'axe', label: 'Axe de recherche', options: this.options().domaines.map(d => ({ value: String(d.id), label: d.nom })),
      match: (c, v) => (c.domaines ?? []).some(d => String(d.id) === v) },
    { key: 'fiche', label: 'Fiche', options: [{ value: 'incomplete', label: 'À compléter' }, { value: 'complete', label: 'Complète' }],
      match: (c, v) => (v === 'incomplete') === incomplete(c) },
    { key: 'validation', label: 'Statut de la fiche', options: Object.entries(VALIDATION_LABEL).map(([value, label]) => ({ value, label })),
      match: (c, v) => validation(c) === v },
  ]);

  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (c: Chercheur) => boolean) => (rows ? rows.filter(f).length : undefined);
    const pubsLoaded = this.store.publications() !== null;
    return [
      { label: 'Chercheurs', icon: 'users', value: rows?.length, apply: {} },
      { label: 'Avec publication validée', icon: 'check', value: pubsLoaded ? n(c => (this.pubCount().get(c.compte.id) ?? 0) > 0) : rows ? null : undefined },
      { label: 'Fiches à compléter', icon: 'alert', value: n(incomplete), apply: { filters: { fiche: 'incomplete' } } },
      { label: 'Sans axe de recherche', icon: 'layers', value: n(c => !c.domaines?.length) },
    ];
  });

  protected readonly primary = (c: Chercheur): DtPrimary =>
    incomplete(c) ? { key: 'edit', label: 'Compléter', emphasis: true }
      : !published(c) ? { key: 'validate', label: 'Valider', emphasis: true }
      : { key: 'edit', label: 'Modifier' };
  protected readonly actions: DtAction<Chercheur>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'validate', label: 'Valider la fiche', icon: 'check', when: c => !published(c) },
    { key: 'view', label: 'Voir la fiche publique', icon: 'external', when: published },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ];
  protected readonly key = (c: Chercheur) => c.id;
  protected readonly lot = importLot;
  protected readonly label = (c: Chercheur) => fullName(c.compte);
  protected readonly validation = validation;

  constructor() {
    this.load();
  }

  /** Les listes de choix (encadrants, auteurs…) et l'annuaire reprennent la liste à jour au prochain affichage. */
  private refreshLists(): void {
    this.memberOptions.invalidate();
    this.membersApi.invalidate();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.admin.getChercheurs().subscribe({
      next: list => this.rows.set(list),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<Chercheur>): void {
    if (e.key === 'edit') this.open(e.row);
    if (e.key === 'delete') this.toDelete.set(e.row);
    if (e.key === 'validate') this.validate(e.row);
    if (e.key === 'view') window.open(`/chercheurs/${personSlug(e.row.compte.nom, e.row.compte.prenom, e.row.id)}`, '_blank', 'noopener');
  }

  /**
   * Soumet la fiche si elle est en brouillon, puis la valide : elle apparaît sur le site. Le back applique la règle
   * des quatre yeux (l'auteur de la saisie ne la valide pas, sauf le directeur) : son explication est affichée,
   * et la fiche reste « À valider » pour un autre administrateur ou le directeur.
   */
  private validate(c: Chercheur): void {
    this.workflow.validate('chercheurs', c.id).subscribe({
      next: () => {
        this.toast.success(`Fiche de ${fullName(c.compte)} validée : elle apparaît sur le site.`);
        this.refreshLists();
        this.load();
      },
      error: err => {
        const message = (err as { error?: { message?: string } } | null)?.error?.message;
        this.toast.error(message || httpErrorMessage(err, 'La validation de la fiche a échoué.'));
        this.load();
      },
    });
  }

  protected open(item: Chercheur | null): void {
    this.dirty.set(false);
    this.panel.set({ item });
  }

  protected onSave(s: MemberSave): void {
    if (s.kind !== 'chercheurs') return;
    const item = this.panel()?.item;
    this.busy.set(true);
    const req = (item ? this.admin.updateChercheur(item.id, s.update) : this.admin.createChercheur(s.creation!)).pipe(
      switchMap(saved => (s.photo
        ? this.admin.uploadChercheurPhoto(saved.id, s.photo).pipe(
            catchError(() => { this.toast.error('La fiche est enregistrée, mais la photo n’a pas pu être envoyée.'); return of(null); }))
        : of(null))),
    );
    req.subscribe({
      next: () => {
        this.busy.set(false);
        this.form()?.markSaved();
        this.panel.set(null);
        this.toast.success(item ? `Fiche de ${fullName(s.update)} enregistrée.` : `${fullName(s.update)} a été ajouté aux chercheurs.`);
        this.refreshLists();
        this.load();
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement du chercheur a échoué.')); },
    });
  }

  protected confirmDelete(): void {
    const c = this.toDelete();
    if (!c) return;
    this.busy.set(true);
    this.admin.deleteChercheur(c.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.rows.update(r => r?.filter(x => x.id !== c.id) ?? null);
        this.refreshLists();
        this.toast.success(`Fiche de ${fullName(c.compte)} supprimée.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  protected deleteMany(list: Chercheur[]): void {
    forkJoin(list.map(c => this.admin.deleteChercheur(c.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      const done = list.length - failed;
      if (done) this.toast.success(`${plural(done, 'chercheur supprimé', 'chercheurs supprimés')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      if (done) this.refreshLists();
      this.load();
    });
  }

  protected openImport(): void {
    openImport(this.router, 'chercheurs', '/admin/chercheurs');
  }
}
