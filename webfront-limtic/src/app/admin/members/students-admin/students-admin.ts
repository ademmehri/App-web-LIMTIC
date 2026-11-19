import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Observable, catchError, forkJoin, of, switchMap } from 'rxjs';

import {
  AdminStudent, DefenseInput, Student, StudentInput, StudentType, isDoctorant,
} from '../../../models/student.model';
import { StudentService } from '../../../services/student.service';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { CinMask } from '../../../students/cin-mask/cin-mask';
import { DefenseDialog } from '../../../students/defense-dialog/defense-dialog';
import { StudentRow, VALIDATION_LABEL, WORDING, countLabel, supervisorsOf, toRow } from '../../../students/student-labels';
import { AdminAccess } from '../../core/admin-access.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { MemberForm, MemberSave } from '../member-form/member-form';
import { frDate, fullName, plural } from '../format';

const year = new Date().getFullYear();

/** Doctorants ou mastériens (`data: { type }`) : GET/POST/PUT/DELETE /api/admin/{type}. */
@Component({
  selector: 'app-students-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, DtCell, Avatar, StatusPill, CinMask, SidePanel, MemberForm, ConfirmDialog, DefenseDialog],
  templateUrl: './students-admin.html',
})
export class StudentsAdmin {
  private readonly service = inject(StudentService);
  private readonly toast = inject(ToastService);
  private readonly form = viewChild(MemberForm);
  private readonly importInput = viewChild<ElementRef<HTMLInputElement>>('importInput');

  protected readonly type: StudentType = inject(ActivatedRoute).snapshot.data['type'] === 'masteriens' ? 'masteriens' : 'doctorants';
  protected readonly w = WORDING[this.type];
  protected readonly isDoc = this.type === 'doctorants';
  protected readonly showCin = inject(AdminAccess).isStaff();
  protected readonly validationLabel = VALIDATION_LABEL;

  protected readonly rows = signal<AdminStudent[] | null>(null);
  protected readonly error = signal(false);
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });

  protected readonly panel = signal<{ item: AdminStudent | null } | null>(null);
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly defense = signal<StudentRow | null>(null);
  protected readonly toArchive = signal<AdminStudent | null>(null);

  protected readonly columns: DtColumn<AdminStudent>[] = [
    { key: 'nom', label: this.isDoc ? 'Doctorant' : 'Mastérien', primary: true, hideable: false, width: 'lg', value: s => fullName(s) },
    { key: 'cin', label: 'CIN', visible: false, width: 'sm', searchable: false, sortable: false, value: s => s.cin },
    { key: 'sujet', label: this.isDoc ? 'Sujet de thèse' : 'Sujet du mémoire', width: 'lg', value: s => s.sujet },
    { key: 'encadrants', label: this.w.supervisor, width: 'md', value: s => supervisorsOf(s).map(p => fullName(p)).join(', ') },
    { key: 'axe', label: 'Axe', value: s => s.axe?.nom },
    { key: 'inscription', label: 'Inscription', width: 'sm', value: s => s.dateInscription, },
    this.isDoc
      ? { key: 'annee', label: 'Année', align: 'end', width: 'xs', value: s => (isDoctorant(s) && s.statut === 'EN_COURS' ? s.anneeThese : null) }
      : { key: 'promotion', label: 'Promotion', width: 'sm', value: s => (isDoctorant(s) ? null : s.promotion) },
    { key: 'statut', label: 'Statut', width: 'sm', value: s => (s.statut === 'EN_COURS' ? 'En cours' : this.w.done) },
    { key: 'validation', label: 'Fiche', width: 'sm', value: s => VALIDATION_LABEL[s.validation] },
  ];

  protected readonly tabs: DtTab[] = [
    { key: 'en-cours', label: 'En cours' },
    { key: 'termines', label: this.w.doneMany },
  ];
  protected readonly tabMatch = (s: AdminStudent, tab: string) => (tab === 'en-cours') === (s.statut === 'EN_COURS');

  protected readonly filters = computed<DtFilter<AdminStudent>[]>(() => {
    const rows = this.rows() ?? [];
    const people = new Map<string, string>();
    rows.forEach(s => supervisorsOf(s).forEach(p => p.slug && people.set(p.slug, fullName(p))));
    const list: DtFilter<AdminStudent>[] = [
      { key: 'axe', label: 'Axe', options: this.options().axes.map(a => ({ value: a.slug, label: a.nom })), match: (s, v) => s.axe?.slug === v },
      { key: this.w.supervisorParam, label: this.w.supervisor, options: [...people].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr')),
        match: (s, v) => supervisorsOf(s).some(p => p.slug === v) },
      { key: 'fiche', label: 'Fiche', options: Object.entries(VALIDATION_LABEL).map(([value, label]) => ({ value, label })), match: (s, v) => s.validation === v },
    ];
    if (this.isDoc) {
      list.push({ key: 'niveau', label: 'Année de thèse', options: ['1', '2', '3', '4', '5'].map(n => ({ value: n, label: n === '5' ? '5e année et plus' : `${n}${n === '1' ? 're' : 'e'} année` })),
        match: (s, v) => isDoctorant(s) && s.statut === 'EN_COURS' && (v === '5' ? s.anneeThese >= 5 : s.anneeThese === Number(v)) });
    } else {
      const promos = [...new Set(rows.map(s => (isDoctorant(s) ? '' : s.promotion)).filter(Boolean))].sort().reverse();
      list.push({ key: 'promotion', label: 'Promotion', options: promos.map(p => ({ value: p, label: p })), match: (s, v) => !isDoctorant(s) && s.promotion === v });
    }
    return list;
  });

  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (s: AdminStudent) => boolean) => (rows ? rows.filter(f).length : undefined);
    return [
      { label: 'Total', icon: this.isDoc ? 'cap' : 'book', value: rows?.length, apply: {} },
      { label: 'En cours', icon: 'clock', value: n(s => s.statut === 'EN_COURS'), apply: { tab: 'en-cours' } },
      { label: `${this.w.doneMany} en ${year}`, icon: 'award', value: n(s => s.statut !== 'EN_COURS' && s.dateSoutenance?.startsWith(String(year)) === true), apply: { tab: 'termines' } },
      { label: this.isDoc ? 'Sans directeur' : 'Sans encadrant', icon: 'alert', value: n(s => !supervisorsOf(s).some(p => p.slug || p.nom)) },
    ];
  });

  protected readonly primary = (s: AdminStudent): DtPrimary => {
    if (s.validation === 'SOUMIS') return { key: 'validate', label: 'Valider', emphasis: true };
    if (s.validation === 'BROUILLON') return { key: 'edit', label: 'Compléter' };
    return { key: 'view', label: 'Voir' };
  };
  protected readonly actions: DtAction<AdminStudent>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'defend', label: this.isDoc ? 'Marquer comme soutenu' : 'Marquer comme diplômé', icon: 'award', when: s => s.statut === 'EN_COURS' },
    { key: 'view', label: 'Voir la fiche publique', icon: 'external', when: s => s.validation === 'VALIDE' },
    { key: 'archive', label: 'Archiver', icon: 'archive', danger: true },
  ];
  protected readonly key = (s: AdminStudent) => s.id;
  protected readonly label = (s: AdminStudent) => fullName(s);
  protected readonly frDate = frDate;
  protected readonly supervisors = (s: Student) => supervisorsOf(s);
  protected readonly name = (p: { prenom: string; nom: string }) => fullName(p);
  protected readonly names = (list: { prenom: string; nom: string }[]) => list.map(fullName).join(', ');

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.service.adminList(this.type).subscribe({
      next: list => this.rows.set(list),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<AdminStudent>): void {
    switch (e.key) {
      case 'edit': return this.open(e.row);
      case 'defend': return this.defense.set(toRow(e.row));
      case 'archive': return this.toArchive.set(e.row);
      case 'validate': return this.validate(e.row);
      case 'view': window.open(`${this.w.path}/${e.row.slug}`, '_blank', 'noopener'); return;
    }
  }

  protected open(item: AdminStudent | null): void {
    this.dirty.set(false);
    this.panel.set({ item });
  }

  private inputOf(s: AdminStudent): StudentInput {
    return {
      nom: s.nom, prenom: s.prenom, email: s.email ?? null, sujet: s.sujet,
      encadrants: supervisorsOf(s).flatMap(p => (p.slug ? [p.slug] : [])),
      coEncadrants: s.coEncadrants.flatMap(p => (p.slug ? [p.slug] : [])),
      axe: s.axe?.slug ?? null, etablissement: s.etablissement, dateInscription: s.dateInscription,
      anneeThese: isDoctorant(s) ? s.anneeThese : null, promotion: isDoctorant(s) ? null : s.promotion,
      cin: s.cin, validation: s.validation,
    };
  }

  private validate(s: AdminStudent): void {
    this.service.update(this.type, s.id, { ...this.inputOf(s), validation: 'VALIDE' }).subscribe({
      next: saved => {
        this.replace(saved);
        this.toast.success(`Fiche de ${fullName(s)} validée : elle apparaît sur le site.`, {
          label: 'Annuler',
          run: () => this.service.update(this.type, s.id, { ...this.inputOf(s), validation: s.validation }).subscribe(back => this.replace(back)),
        });
      },
      error: err => this.toast.error(httpErrorMessage(err, 'La validation a échoué.')),
    });
  }

  protected onSave(s: MemberSave): void {
    if (s.kind !== 'doctorants' && s.kind !== 'masteriens') return;
    const item = this.panel()?.item;
    this.busy.set(true);
    const req: Observable<AdminStudent> = item ? this.service.update(this.type, item.id, s.input) : this.service.create(this.type, s.input);
    req.pipe(
      switchMap(saved => (s.photo
        ? this.service.uploadPhoto(this.type, saved.id, s.photo).pipe(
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

  protected confirmDefense(input: DefenseInput): void {
    const row = this.defense();
    if (!row) return;
    this.busy.set(true);
    this.service.defend(this.type, row.student.id, input).subscribe({
      next: saved => {
        this.busy.set(false);
        this.defense.set(null);
        this.replace(saved);
        this.toast.success(`${fullName(saved)} : soutenance enregistrée et ajoutée au rapport d’activité.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement de la soutenance a échoué.')); },
    });
  }

  protected confirmArchive(): void {
    const s = this.toArchive();
    if (!s) return;
    this.busy.set(true);
    this.service.archive(this.type, s.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toArchive.set(null);
        this.rows.update(r => r?.filter(x => x.id !== s.id) ?? null);
        this.toast.success(`Fiche de ${fullName(s)} archivée.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’archivage a échoué.')); },
    });
  }

  protected archiveMany(list: AdminStudent[]): void {
    forkJoin(list.map(s => this.service.archive(this.type, s.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      if (list.length - failed) this.toast.success(`${plural(list.length - failed, 'fiche archivée', 'fiches archivées')}.`);
      if (failed) this.toast.error(`${plural(failed, 'archivage a échoué', 'archivages ont échoué')}.`);
      this.load();
    });
  }

  protected chooseImport(): void {
    this.importInput()?.nativeElement.click();
  }

  protected importCsv(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.service.import(this.type, file).subscribe({
      next: report => {
        const imported = `${countLabel(report.importes, 'fiche importée', 'fiches importées')}.`;
        if (report.erreurs.length) {
          const first = report.erreurs[0];
          this.toast.error(`${imported} ${countLabel(report.erreurs.length, 'ligne refusée', 'lignes refusées')} (ligne ${first.ligne} : ${first.message})`);
        } else {
          this.toast.success(imported);
        }
        if (report.importes) this.load();
      },
      error: () => this.toast.error('Le fichier n’a pas pu être importé. Vérifiez son format (CSV UTF-8, séparateur « ; »).'),
    });
  }

  private replace(saved: AdminStudent): void {
    this.rows.update(r => r?.map(x => (x.id === saved.id ? saved : x)) ?? null);
  }
}
