import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { Student, StudentSupervisor, isDoctorant } from '../../../models/student.model';
import { AuthService } from '../../../services/auth-service';
import { StudentService } from '../../../services/student.service';
import { Icon } from '../../../shared/icon/icon';
import { normalize } from '../../core/admin-search.service';

const YEAR = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });

interface Row {
  key: string;
  name: string;
  initials: string;
  type: string;
  sujet: string;
  since: string;
  done: boolean;
  status: string;
  link: string[];
}

/** « Mes étudiants » : doctorants et mastériens que le chercheur connecté encadre (filtre front). */
@Component({
  selector: 'app-my-students-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './my-students-page.html',
  styleUrl: './my-students-page.css',
})
export class MyStudentsPage {
  private readonly auth = inject(AuthService);

  protected readonly rows = signal<Row[] | null | undefined>(undefined);
  protected readonly ongoing = computed(() => (this.rows() ?? []).filter(r => !r.done).length);

  constructor() {
    const service = inject(StudentService);
    forkJoin({
      doctorants: service.list('doctorants'),
      masteriens: service.list('masteriens'),
    }).pipe(catchError(() => of(null))).subscribe(r => {
      this.rows.set(r ? [...r.doctorants, ...r.masteriens].filter(s => this.supervises(s)).map(s => this.toRow(s)) : null);
    });
  }

  private supervises(s: Student): boolean {
    const u = this.auth.user();
    if (!u) return false;
    const me = normalize(`${u.prenom} ${u.nom}`);
    const isMe = (p: StudentSupervisor) => normalize(`${p.prenom} ${p.nom}`) === me;
    const main = isDoctorant(s) ? s.directeurs : [s.encadrant];
    return main.some(isMe) || s.coEncadrants.some(isMe);
  }

  private toRow(s: Student): Row {
    const doc = isDoctorant(s);
    const done = s.statut !== 'EN_COURS';
    return {
      key: `${doc ? 'd' : 'm'}${s.id}`,
      name: `${s.prenom} ${s.nom}`,
      initials: `${s.prenom[0] ?? ''}${s.nom[0] ?? ''}`.toUpperCase(),
      type: doc ? `Doctorant · ${s.anneeThese}e année` : `Mastérien · ${s.promotion}`,
      sujet: s.sujet,
      since: YEAR.format(new Date(s.dateInscription)),
      done,
      status: done ? (doc ? 'Soutenu' : 'Diplômé') : 'En cours',
      link: ['/laboratoire', doc ? 'doctorants' : 'masteriens', s.slug],
    };
  }
}
