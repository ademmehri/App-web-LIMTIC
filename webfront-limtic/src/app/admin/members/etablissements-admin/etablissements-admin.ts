import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';

import { Etablissement, EtablissementInput, EtablissementService } from '../../../services/etablissement.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtPrimary, DtStat } from '../../ui/data-table/data-table.types';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { plural } from '../format';

const blank = (): EtablissementInput => ({ nom: '', universite: '', ville: '' });
const IN_USE = 'Cet établissement est encore rattaché à des membres : modifiez leurs fiches avant de le supprimer.';

/** 409 : établissement encore utilisé par une fiche (suppression) ou nom déjà pris. */
const deleteError = (err: unknown) => ((err as { status?: number } | null)?.status === 409 ? IN_USE : httpErrorMessage(err, 'La suppression a échoué.'));

/**
 * Établissements de rattachement (GET/POST/PUT/DELETE /api/admin/etablissements). Les fiches et l'import de
 * données retrouvent l'établissement par son nom : « ISI » correspond à « ISI » comme à « ISI, Université… ».
 */
@Component({
  selector: 'app-etablissements-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DataTable, SidePanel, ConfirmDialog, Icon],
  templateUrl: './etablissements-admin.html',
})
export class EtablissementsAdmin {
  private readonly service = inject(EtablissementService);
  private readonly toast = inject(ToastService);

  protected readonly rows = signal<Etablissement[] | null>(null);
  protected readonly error = signal(false);
  protected readonly busy = signal(false);
  protected readonly panel = signal<{ item: Etablissement | null } | null>(null);
  protected readonly toDelete = signal<Etablissement | null>(null);
  protected readonly submitted = signal(false);
  protected readonly dirty = signal(false);
  protected f: EtablissementInput = blank();
  private initial = JSON.stringify(blank());

  protected readonly columns: DtColumn<Etablissement>[] = [
    { key: 'nom', label: 'Établissement', primary: true, hideable: false, width: 'lg', value: e => e.nom },
    { key: 'universite', label: 'Université', width: 'lg', value: e => e.universite ?? '' },
    { key: 'ville', label: 'Ville', width: 'sm', value: e => e.ville ?? '' },
  ];

  protected readonly stats = computed<DtStat[]>(() => [
    { label: 'Établissements', icon: 'building', value: this.rows()?.length, apply: {} },
  ]);

  protected readonly primary = (): DtPrimary => ({ key: 'edit', label: 'Modifier' });
  protected readonly actions: DtAction<Etablissement>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ];
  protected readonly key = (e: Etablissement) => e.id;
  protected readonly label = (e: Etablissement) => e.nom;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.service.list().subscribe({
      next: list => this.rows.set([...list].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<Etablissement>): void {
    if (e.key === 'edit') this.open(e.row);
    else if (e.key === 'delete') this.toDelete.set(e.row);
  }

  protected open(item: Etablissement | null): void {
    this.f = item ? { nom: item.nom, universite: item.universite ?? '', ville: item.ville ?? '' } : blank();
    this.initial = JSON.stringify(this.f);
    this.dirty.set(false);
    this.submitted.set(false);
    this.panel.set({ item });
  }

  protected changed(): void {
    this.dirty.set(JSON.stringify(this.f) !== this.initial);
  }

  protected errors(): Partial<Record<keyof EtablissementInput, string>> {
    const e: Partial<Record<keyof EtablissementInput, string>> = {};
    if (!this.f.nom.trim()) e.nom = 'Indiquez le nom de l’établissement.';
    else if (this.f.nom.trim().length > 200) e.nom = '200 caractères maximum.';
    if ((this.f.universite ?? '').trim().length > 200) e.universite = '200 caractères maximum.';
    if ((this.f.ville ?? '').trim().length > 100) e.ville = '100 caractères maximum.';
    return e;
  }

  protected save(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (Object.keys(this.errors()).length) return;
    const item = this.panel()?.item;
    const input: EtablissementInput = {
      nom: this.f.nom.trim(),
      universite: this.f.universite?.trim() || null,
      ville: this.f.ville?.trim() || null,
    };
    this.busy.set(true);
    (item ? this.service.update(item.id, input) : this.service.create(input)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.dirty.set(false);
        this.panel.set(null);
        this.toast.success(item ? `Établissement « ${saved.nom} » modifié.` : `Établissement « ${saved.nom} » ajouté.`);
        this.load();
      },
      error: err => {
        this.busy.set(false);
        this.toast.error(httpErrorMessage(err, 'L’enregistrement de l’établissement a échoué.'));
      },
    });
  }

  protected confirmDelete(): void {
    const e = this.toDelete();
    if (!e) return;
    this.busy.set(true);
    this.service.delete(e.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.rows.update(r => r?.filter(x => x.id !== e.id) ?? null);
        this.toast.success(`Établissement « ${e.nom} » supprimé.`);
      },
      error: err => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.toast.error(deleteError(err));
      },
    });
  }

  protected deleteMany(list: Etablissement[]): void {
    forkJoin(list.map(e => this.service.delete(e.id).pipe(catchError(err => of({ err }))))).subscribe(results => {
      const failed = results.filter(r => r && typeof r === 'object' && 'err' in r) as { err: unknown }[];
      const done = list.length - failed.length;
      if (done) this.toast.success(`${plural(done, 'établissement supprimé', 'établissements supprimés')}.`);
      if (failed.length) {
        this.toast.error(failed.some(f => (f.err as { status?: number })?.status === 409)
          ? `${plural(failed.length, 'établissement non supprimé', 'établissements non supprimés')} : encore rattachés à des membres.`
          : `${plural(failed.length, 'suppression a échoué', 'suppressions ont échoué')}.`);
      }
      this.load();
    });
  }
}
