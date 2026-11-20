import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, of, switchMap } from 'rxjs';

import { CADRE_GRADES, Cadre, CadreInput } from '../../../models/cadre.model';
import { CadreService } from '../../../services/cadre.service';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { CinMask } from '../../../students/cin-mask/cin-mask';
import { AdminAccess } from '../../core/admin-access.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { MemberForm, MemberSave, yearsSince } from '../member-form/member-form';
import { frDate, fullName, plural } from '../format';
import { importLot, openImport } from '../../import/import-link';

const inputOf = (c: Cadre, patch: Partial<CadreInput> = {}): CadreInput => ({
  nom: c.nom, prenom: c.prenom, email: c.email, cin: c.cin, grade: c.grade, etablissement: c.etablissement,
  axe: c.axe?.slug ?? null, dateRecrutement: c.dateRecrutement, statut: c.statut, ...patch,
});

/** Cadres équivalents assistant (GET/POST/PUT/DELETE /api/admin/cadres). */
@Component({
  selector: 'app-cadres-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, DtCell, Avatar, StatusPill, CinMask, SidePanel, MemberForm, ConfirmDialog],
  templateUrl: './cadres-admin.html',
})
export class CadresAdmin {
  private readonly router = inject(Router);
  private readonly service = inject(CadreService);
  private readonly toast = inject(ToastService);
  private readonly form = viewChild(MemberForm);

  protected readonly showCin = inject(AdminAccess).isStaff();
  protected readonly rows = signal<Cadre[] | null>(null);
  protected readonly error = signal(false);
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });
  protected readonly panel = signal<{ item: Cadre | null } | null>(null);
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly toDelete = signal<Cadre | null>(null);

  protected readonly columns: DtColumn<Cadre>[] = [
    { key: 'nom', label: 'Cadre', primary: true, hideable: false, width: 'lg', value: c => fullName(c) },
    { key: 'cin', label: 'CIN', visible: false, sortable: false, searchable: false, width: 'sm', value: c => c.cin },
    { key: 'grade', label: 'Grade', value: c => c.grade },
    { key: 'axe', label: 'Axe', value: c => c.axe?.nom },
    { key: 'recrutement', label: 'Recrutement', width: 'sm', value: c => c.dateRecrutement },
    { key: 'anciennete', label: 'Ancienneté', align: 'end', width: 'xs', value: c => yearsSince(c.dateRecrutement) },
    { key: 'statut', label: 'Statut', width: 'sm', value: c => (c.statut === 'ACTIF' ? 'En poste' : 'Archivé') },
  ];

  protected readonly tabs: DtTab[] = [{ key: 'actifs', label: 'En poste' }, { key: 'archives', label: 'Archivés' }];
  protected readonly tabMatch = (c: Cadre, tab: string) => (tab === 'actifs') === (c.statut === 'ACTIF');

  protected readonly filters = computed<DtFilter<Cadre>[]>(() => [
    { key: 'grade', label: 'Grade', options: CADRE_GRADES.map(g => ({ value: g, label: g })), match: (c, v) => c.grade === v },
    { key: 'axe', label: 'Axe', options: this.options().axes.map(a => ({ value: a.slug, label: a.nom })), match: (c, v) => c.axe?.slug === v },
  ]);

  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (c: Cadre) => boolean) => (rows ? rows.filter(f).length : undefined);
    return [
      { label: 'Total', icon: 'briefcase', value: rows?.length, apply: {} },
      { label: 'En poste', icon: 'check', value: n(c => c.statut === 'ACTIF'), apply: { tab: 'actifs' } },
      { label: 'Sans axe', icon: 'layers', value: n(c => c.statut === 'ACTIF' && !c.axe) },
      { label: 'Archivés', icon: 'archive', value: n(c => c.statut === 'ARCHIVE'), apply: { tab: 'archives' } },
    ];
  });

  protected readonly primary = (c: Cadre): DtPrimary =>
    c.statut === 'ARCHIVE' ? { key: 'restore', label: 'Réactiver' } : !c.axe || !c.email ? { key: 'edit', label: 'Compléter', emphasis: true } : { key: 'edit', label: 'Modifier' };
  protected readonly actions: DtAction<Cadre>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'archive', label: 'Archiver', icon: 'archive', when: c => c.statut === 'ACTIF' },
    { key: 'restore', label: 'Réactiver', icon: 'undo', when: c => c.statut === 'ARCHIVE' },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ];
  protected readonly key = (c: Cadre) => c.id;
  protected readonly lot = importLot;
  protected readonly label = (c: Cadre) => fullName(c);
  protected readonly frDate = frDate;
  protected readonly seniority = (c: Cadre) => {
    const n = yearsSince(c.dateRecrutement);
    return n < 1 ? 'Moins d’un an' : plural(n, 'an', 'ans');
  };

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.service.list().subscribe({
      next: list => this.rows.set(list),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<Cadre>): void {
    if (e.key === 'edit') this.open(e.row);
    else if (e.key === 'archive') this.setStatus(e.row, 'ARCHIVE');
    else if (e.key === 'restore') this.setStatus(e.row, 'ACTIF');
    else if (e.key === 'delete') this.toDelete.set(e.row);
  }

  protected open(item: Cadre | null): void {
    this.dirty.set(false);
    this.panel.set({ item });
  }

  private setStatus(c: Cadre, statut: Cadre['statut']): void {
    this.service.update(c.id, inputOf(c, { statut })).subscribe({
      next: saved => {
        this.replace(saved);
        this.toast.success(`${fullName(c)} : ${statut === 'ARCHIVE' ? 'fiche archivée' : 'fiche réactivée'}.`, {
          label: 'Annuler',
          run: () => this.service.update(c.id, inputOf(c)).subscribe(back => this.replace(back)),
        });
      },
      error: err => this.toast.error(httpErrorMessage(err, 'Le changement de statut a échoué.')),
    });
  }

  protected onSave(s: MemberSave): void {
    if (s.kind !== 'cadres') return;
    const item = this.panel()?.item;
    this.busy.set(true);
    const req: Observable<Cadre> = item ? this.service.update(item.id, s.input) : this.service.create(s.input);
    req.pipe(
      switchMap(saved => (s.photo
        ? this.service.uploadPhoto(saved.id, s.photo).pipe(
            catchError(() => { this.toast.error('La fiche est enregistrée, mais la photo n’a pas pu être envoyée.'); return of(null); }),
            switchMap(r => of(r ? { ...saved, photoUrl: r.photoUrl } : saved)))
        : of(saved))),
    ).subscribe({
      next: saved => {
        this.busy.set(false);
        this.form()?.markSaved();
        this.panel.set(null);
        if (item) this.replace(saved); else this.rows.update(r => [saved, ...(r ?? [])]);
        this.toast.success(item ? `Fiche de ${fullName(saved)} enregistrée.` : `Fiche de ${fullName(saved)} ajoutée.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement a échoué.')); },
    });
  }

  protected confirmDelete(): void {
    const c = this.toDelete();
    if (!c) return;
    this.busy.set(true);
    this.service.remove(c.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.rows.update(r => r?.filter(x => x.id !== c.id) ?? null);
        this.toast.success(`Fiche de ${fullName(c)} supprimée.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  protected deleteMany(list: Cadre[]): void {
    forkJoin(list.map(c => this.service.remove(c.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      if (list.length - failed) this.toast.success(`${plural(list.length - failed, 'fiche supprimée', 'fiches supprimées')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      this.load();
    });
  }

  private replace(saved: Cadre): void {
    this.rows.update(r => r?.map(x => (x.id === saved.id ? saved : x)) ?? null);
  }

  protected openImport(): void {
    openImport(this.router, 'cadres', '/admin/cadres');
  }
}
