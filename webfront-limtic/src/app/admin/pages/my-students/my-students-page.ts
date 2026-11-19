import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';

import { Student, StudentSupervisor, isDoctorant } from '../../../models/student.model';
import { AuthService } from '../../../services/auth-service';
import { StudentService } from '../../../services/student.service';
import { WORDING, supervisorsOf } from '../../../students/student-labels';
import { normalize } from '../../core/admin-search.service';
import { frDate, fullName } from '../../members/format';
import { Avatar } from '../../ui/avatar/avatar';
import { DataTable } from '../../ui/data-table/data-table';
import { DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { StatusPill } from '../../ui/status-pill/status-pill';

interface Row {
  key: string;
  student: Student;
  doc: boolean;
  role: 'Directeur' | 'Encadrant' | 'Co-encadrant';
}

/** « Mes étudiants » : doctorants et mastériens que le chercheur connecté encadre (filtre côté front). */
@Component({
  selector: 'app-my-students-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, DtCell, Avatar, StatusPill],
  templateUrl: './my-students-page.html',
})
export class MyStudentsPage {
  private readonly auth = inject(AuthService);
  private readonly service = inject(StudentService);

  protected readonly rows = signal<Row[] | null>(null);
  protected readonly error = signal(false);

  protected readonly columns: DtColumn<Row>[] = [
    { key: 'nom', label: 'Étudiant', primary: true, hideable: false, width: 'lg', value: r => fullName(r.student) },
    { key: 'type', label: 'Parcours', width: 'sm', value: r => (r.doc ? 'Doctorat' : 'Mastère') },
    { key: 'role', label: 'Mon rôle', width: 'sm', value: r => r.role },
    { key: 'sujet', label: 'Sujet', width: 'lg', value: r => r.student.sujet },
    { key: 'inscription', label: 'Inscription', width: 'sm', value: r => r.student.dateInscription },
    { key: 'statut', label: 'Statut', width: 'sm', value: r => (r.student.statut === 'EN_COURS' ? 'En cours' : 'Terminé') },
  ];
  protected readonly tabs: DtTab[] = [{ key: 'doctorants', label: 'Doctorants' }, { key: 'masteriens', label: 'Mastériens' }];
  protected readonly tabMatch = (r: Row, tab: string) => r.doc === (tab === 'doctorants');
  protected readonly filters: DtFilter<Row>[] = [
    { key: 'statut', label: 'Statut', options: [{ value: 'en-cours', label: 'En cours' }, { value: 'termines', label: 'Terminés' }],
      match: (r, v) => (v === 'en-cours') === (r.student.statut === 'EN_COURS') },
  ];
  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (r: Row) => boolean) => (rows ? rows.filter(f).length : undefined);
    return [
      { label: 'Étudiants encadrés', icon: 'users', value: rows?.length, apply: {} },
      { label: 'Doctorants en cours', icon: 'cap', value: n(r => r.doc && r.student.statut === 'EN_COURS'), apply: { tab: 'doctorants', filters: { statut: 'en-cours' } } },
      { label: 'Mastériens en cours', icon: 'book', value: n(r => !r.doc && r.student.statut === 'EN_COURS'), apply: { tab: 'masteriens', filters: { statut: 'en-cours' } } },
      { label: 'Parcours terminés', icon: 'award', value: n(r => r.student.statut !== 'EN_COURS'), apply: { filters: { statut: 'termines' } } },
    ];
  });
  protected readonly primary = (): DtPrimary => ({ key: 'view', label: 'Voir la fiche' });
  protected readonly key = (r: Row) => r.key;
  protected readonly label = (r: Row) => fullName(r.student);
  protected readonly frDate = frDate;
  protected readonly subtitle = (r: Row) => (isDoctorant(r.student)
    ? (r.student.statut === 'EN_COURS' ? `${r.student.anneeThese}e année` : `Soutenue${r.student.dateSoutenance ? ` en ${r.student.dateSoutenance.slice(0, 4)}` : ''}`)
    : `Promotion ${r.student.promotion}`);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    forkJoin({ d: this.service.list('doctorants'), m: this.service.list('masteriens') }).subscribe({
      next: ({ d, m }) => this.rows.set([...d, ...m].flatMap(s => this.toRow(s))),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<Row>): void {
    const w = WORDING[e.row.doc ? 'doctorants' : 'masteriens'];
    window.open(`${w.path}/${e.row.student.slug}`, '_blank', 'noopener');
  }

  private toRow(s: Student): Row[] {
    const u = this.auth.user();
    if (!u) return [];
    const me = normalize(`${u.prenom} ${u.nom}`);
    const isMe = (p: StudentSupervisor) => normalize(fullName(p)) === me;
    const doc = isDoctorant(s);
    const role = supervisorsOf(s).some(isMe) ? (doc ? 'Directeur' : 'Encadrant') : s.coEncadrants.some(isMe) ? 'Co-encadrant' : null;
    return role ? [{ key: `${doc ? 'd' : 'm'}${s.id}`, student: s, doc, role }] : [];
  }
}
